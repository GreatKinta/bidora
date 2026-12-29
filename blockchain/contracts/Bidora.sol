// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Sealed first-price auctions. No iteration over bidders at finalization.
contract Bidora {
    address public immutable admin;
    address public immutable registrar;
    address public immutable treasury;
    uint public count;
    uint public penalties;
    uint public fees;
    mapping(address => uint) public buyLock;
    mapping(address => uint) public sellLock;
    mapping(uint => uint) public paused;
    mapping(uint => bool) public counterfeit;
    mapping(uint => bool) public collected;
    // Terminal orders have already been allocated, even if the wallet has not withdrawn.
    enum Stage { None, Packing, Transit, Delivered, Dispute, ReturnDue, Returning, Closed }
    struct Order {
        Stage stage;
        Stage previous;
        uint due;
        uint remaining;
        uint refund;
        bool extended;
        bool tracked;
        bool returnTracked;
        uint updated;
        uint fault;
    }
    mapping(uint => Order) public orders;
    event Status(uint indexed id, Stage stage, uint due, bytes32 record);
    event Settled(uint indexed id, uint refund, uint sellerNet, uint fee, uint fault);
    event Moderated(uint indexed id,uint action,bytes32 record);
    event Fake(uint indexed id,address indexed seller);
    modifier serviceOnly() {require(msg.sender==registrar,"registrar only"); _;}
    function permissions(address account,bool active,uint buyUntil,uint sellUntil) external serviceOnly {
        require(account!=address(0)&&account!=admin&&account!=treasury&&account!=registrar,"reserved");
        verified[account]=active;
        buyLock[account]=buyUntil;
        sellLock[account]=sellUntil;
    }
    function startAfter(uint oldCount) external serviceOnly {
        require(count==0 && oldCount>0,"started");
        count=oldCount;
    }
    function ticket(uint id,address who,bytes32 digest,bytes calldata sig) private view {
        bytes32 h=keccak256(abi.encode(block.chainid,address(this),id,who,digest));
        bytes32 signed=keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32",h));
        require(sig.length==65 && ecrecover(signed,uint8(sig[64]),bytes32(sig[:32]),bytes32(sig[32:64]))==registrar,"missing proof");
    }
    mapping(address => bool) public verified;
    mapping(bytes32 => bool) public used;
    mapping(bytes32 => uint) public latest;
    mapping(address => uint) public balance;

    enum State { Live, Awaiting, Sold, Failed, Cancelled }
    struct Lot {
        address seller;
        uint floor;
        uint deposit;
        uint bidEnd;
        uint revealEnd;
        uint payEnd;
        uint bids;
        uint opened;
        address winner;
        uint best;
        uint rank;
        State state;
        bytes32 terms;
    }
    struct Offer { bytes32 digest; uint order; bool revealed; bool refunded; }
    mapping(uint => Lot) private lots;
    mapping(uint => mapping(address => Offer)) public offers;

    // Append-only storage: existing lots start with zero revisions.
    mapping(uint => uint) public revisions;
    event BidUpdated(uint indexed id,address indexed wallet,bytes32 previous,bytes32 digest);
    event Registered(address indexed wallet);
    event Created(uint indexed id, bytes32 indexed product, bytes32 indexed request, address seller, bytes32 terms);
    event Committed(uint indexed id,address indexed wallet);
    event Revealed(uint indexed id,address indexed wallet,uint price);
    event Finalized(uint indexed id,address winner,uint best,uint forfeited);
    event Defaulted(uint indexed id,address indexed wallet,uint fee);
    event Paid(uint indexed id,address indexed wallet,uint price);
    event Refunded(uint indexed id,address indexed wallet,uint amount);
    event Withdrawn(address indexed wallet,uint amount);

    constructor(address operator,address service,address fund) {
        require(operator!=address(0) && service!=address(0) && fund!=address(0)
            && operator!=service && operator!=fund && service!=fund,"roles");
        admin=operator; registrar=service; treasury=fund;
    }
    function register(address wallet) external {
        require(msg.sender==registrar,"registrar only");
        require(wallet!=address(0) && wallet!=admin && wallet!=registrar && wallet!=treasury,"reserved");
        verified[wallet]=true;
        emit Registered(wallet);
    }
    function lot(uint id) external view returns(Lot memory) {
        require(id>0 && id<=count,"lot");
        return lots[id];
    }
    function create(bytes32 product, bytes32 request, address seller, uint floor, uint deposit,
                    uint[3] calldata durations, bytes32 terms) external returns(uint id){
        require(msg.sender==admin,"admin only");
        require(verified[seller] && sellLock[seller]<=block.timestamp && floor>deposit && deposit>0,"terms");
        require(!used[request],"duplicate");
        uint prev=latest[product];
        if(prev!=0) require(lots[prev].state==State.Failed && lots[prev].seller==seller,"not relistable");
        for(uint i; i<3; i++) require(durations[i]>=60 && durations[i]<=30 days,"duration");
        used[request]=true;
        latest[product]=id=++count;
        Lot storage l=lots[id];
        l.seller=seller;
        l.terms=terms;
        l.floor=floor;
        l.deposit=deposit;
        l.bidEnd=block.timestamp+durations[0];
        l.revealEnd=l.bidEnd+durations[1];
        l.payEnd=l.revealEnd+durations[2];
        emit Created(id,product,request,seller,terms);
    }
    function commit(uint id,bytes32 digest,bytes calldata proof) external payable {
        Lot storage l=lots[id];
        require(verified[msg.sender] && msg.sender!=l.seller && buyLock[msg.sender]<=block.timestamp,"ineligible");
        require(l.state==State.Live && paused[id]==0,"inactive");
        require(block.timestamp<l.bidEnd,"time or deposit");
        _take(l.deposit,true);
        require(digest!=0 && offers[id][msg.sender].order==0,"duplicate");
        ticket(id,msg.sender,digest,proof);
        offers[id][msg.sender]=Offer(digest,++l.bids + revisions[id],false,false);
        emit Committed(id,msg.sender);
    }
    function updateBid(uint id,bytes32 previous,bytes32 digest,bytes calldata proof) external {
        Lot storage l=lots[id];
        Offer storage o=offers[id][msg.sender];
        require(verified[msg.sender] && msg.sender!=l.seller && buyLock[msg.sender]<=block.timestamp,"ineligible");
        require(l.state==State.Live && paused[id]==0 && block.timestamp<l.bidEnd,"inactive");
        require(o.order!=0 && !o.revealed && o.digest==previous,"stale bid");
        require(digest!=0 && digest!=previous,"invalid digest");
        ticket(id,msg.sender,digest,proof);
        o.digest=digest;
        o.order=l.bids + ++revisions[id];
        emit BidUpdated(id,msg.sender,previous,digest);
    }
    function reveal(uint id,uint price,bytes32 salt) external {
        Lot storage l=lots[id];
        Offer storage o=offers[id][msg.sender];
        require(l.state==State.Live && paused[id]==0,"inactive");
        require(block.timestamp>=l.bidEnd && block.timestamp<l.revealEnd,"reveal time");
        require(price>=l.floor && o.order>0 && !o.revealed,"offer");
        require(o.digest==keccak256(abi.encode(block.chainid,address(this),id,msg.sender,price,salt)),"mismatch");
        o.revealed=true;
        l.opened++;
        if(price>l.best || (price==l.best && o.order<l.rank)){
            l.rank=o.order;
            l.winner=msg.sender;
            l.best=price;
        }
        emit Revealed(id,msg.sender,price);
    }
    function penalize(uint amount) private {
        penalties+=amount;
        balance[treasury]+=amount;
    }
    function finalize(uint id) public {
        Lot storage l=lots[id];
        require(l.seller!=address(0) && paused[id]==0 && block.timestamp>=l.revealEnd,"not ready");
        bool first=l.state==State.Live;
        if(first){
            uint pending=(l.bids-l.opened)*l.deposit;
            if(l.opened==0) collect(id);
            l.state=l.opened>0?State.Awaiting:State.Failed;
            emit Finalized(id,l.winner,l.best,pending);
        }
        if(l.state==State.Awaiting && block.timestamp>=l.payEnd){
            l.state=State.Failed;
            collect(id);
            penalize(l.deposit);
            emit Defaulted(id,l.winner,l.deposit);
        } else require(first,"nothing due");
    }
    function pay(uint id,bytes calldata proof) external payable {
        Lot storage l=lots[id];
        if(l.state==State.Live) finalize(id);
        require(paused[id]==0 && l.state==State.Awaiting && msg.sender==l.winner && block.timestamp<l.payEnd,"not payable");
        _take(l.best-l.deposit,false);
        l.state=State.Sold;
        ticket(id,msg.sender,bytes32(0),proof);
        move(id,Stage.Packing,block.timestamp+72 hours,0);
        emit Paid(id,msg.sender,l.best);
    }
    function refund(uint id) external { claim(id,msg.sender); }
    function claim(uint id,address who) public {
        Lot storage l=lots[id];
        Offer storage o=offers[id][who];
        if(l.state==State.Live) finalize(id);
        bool eligible=l.state==State.Cancelled || (o.revealed && l.winner!=who) || (counterfeit[id] && !o.revealed && !collected[id]);
        require(eligible && o.order>0 && !o.refunded,"no refund");
        o.refunded=true;
        balance[who]+=l.deposit;
        emit Refunded(id,who,l.deposit);
    }
    function withdraw() external {
        uint amount=balance[msg.sender];
        require(amount>0,"empty");
        balance[msg.sender]=0;
        _payOut(amount);
        emit Withdrawn(msg.sender,amount);
    }
    function _take(uint amount,bool deposit) internal virtual {
        if(deposit) require(msg.value==amount,"time or deposit");
        require(msg.value==amount,"amount");
    }
    function _payOut(uint amount) internal virtual {
        (bool ok,)=payable(msg.sender).call{value:amount}("");
        require(ok,"transfer");
    }

    function collect(uint id) private {
        if(collected[id] || counterfeit[id]) return;
        collected[id]=true;
        Lot storage l=lots[id];
        penalize((l.bids-l.opened)*l.deposit);
    }
    function move(uint id,Stage stage,uint due,bytes32 record) private {
        Order storage o=orders[id];
        o.stage=stage;
        o.due=due;
        o.updated=block.timestamp;
        emit Status(id,stage,due,record);
    }
    function settle(uint id,uint back,uint fault) private {
        Lot storage l=lots[id];
        require(l.state==State.Sold && orders[id].stage!=Stage.Closed,"closed");
        uint net=l.best-back;
        uint fee=net/50;
        balance[treasury]+=fee;
        fees+=fee;
        balance[l.seller]+=net-fee;
        balance[l.winner]+=back;
        orders[id].refund=back;
        orders[id].fault=fault;
        collect(id);
        move(id,Stage.Closed,0,0);
        emit Settled(id,back,net-fee,fee,fault);
    }
    function receiveGoods(uint id) external {
        require(msg.sender==lots[id].winner && orders[id].stage==Stage.Delivered,"buyer");
        settle(id,0,0);
    }
    function dispute(uint id,bytes32 record) external {
        Order storage o=orders[id];
        bool customer=msg.sender==lots[id].winner && o.stage==Stage.Delivered && block.timestamp<o.due;
        require(customer || (msg.sender==registrar && o.stage>=Stage.Packing && o.stage<=Stage.Delivered),"dispute");
        o.previous=o.stage;
        o.remaining=o.due>block.timestamp?o.due-block.timestamp:0;
        move(id,Stage.Dispute,block.timestamp+48 hours,record);
    }
    // Admin decisions are relayed by the local registrar. Private evidence stays off-chain.
    function shipping(uint id,uint action,uint amount,bytes32 record) external serviceOnly {
        Order storage o=orders[id];
        Stage s=o.stage;
        uint nowTime=block.timestamp;
        require(record!=0 && s!=Stage.None && s!=Stage.Closed,"order");
        if(action==1 || action==2) {
            require(s==Stage.Packing || s==Stage.ReturnDue,"dispatch");
            if(action==1){
                require(s==Stage.Packing?!o.tracked:!o.returnTracked,"duplicate tracking");
                require(nowTime<o.due,"deadline");
                if(s==Stage.Packing) o.tracked=true;
                else o.returnTracked=true;
            } else {
                require(s==Stage.Packing?o.tracked:o.returnTracked,"tracking");
                move(id,s==Stage.Packing?Stage.Transit:Stage.Returning,nowTime+7 days,record);
            }
        } else if(action==15){
            // A carrier receipt submitted late can prove a timely handover.
            require(s==Stage.ReturnDue && nowTime>=o.due,"return review");
            move(id,Stage.Returning,nowTime+7 days,record);
        } else if(action==3){
            require(s==Stage.Transit,"transit");
            move(id,Stage.Delivered,nowTime+48 hours,record);
        } else if(action==4){
            require(s==Stage.Transit || s==Stage.Returning,"lost");
            settle(id,lots[id].best,s==Stage.Returning?15:0);
        } else if(action==5){
            require(s==Stage.Packing && nowTime>=o.due,"shipment");
            settle(id,lots[id].best,20);
        } else if(action==6){
            require(s==Stage.Dispute && amount<=lots[id].best,"resolution");
            require(!counterfeit[id] || amount==lots[id].best,"counterfeit");
            if(amount==0 && o.previous!=Stage.Delivered)
                move(id,o.previous,nowTime+o.remaining,record);
            // A shipment intercepted by the carrier never reached the buyer.
            else if(amount==lots[id].best && o.previous==Stage.Delivered)
                move(id,Stage.ReturnDue,nowTime+72 hours,record);
            else {
                require(o.previous==Stage.Delivered || amount==lots[id].best,"not received");
                settle(id,amount,amount==0?0:15);
            }
        } else if(action==7){
            require(s==Stage.ReturnDue && nowTime>=o.due && !o.extended,"extension");
            o.extended=true;
            move(id,s,nowTime+48 hours,record);
        } else if(action==8){
            require(s==Stage.ReturnDue && nowTime>=o.due,"return deadline");
            settle(id,0,0);
        } else if(action==9 || action==10){
            require(s==Stage.Returning,"return");
            settle(id,lots[id].best,15);
        } else revert("action");
        emit Moderated(id,action,record);
    }
    function moderate(uint id,uint action,bytes32 record) external serviceOnly {
        Lot storage l=lots[id];
        require(l.seller!=address(0) && record!=0,"lot");
        if(action==11){
            require(l.state<=State.Awaiting,"paid");
            l.state=State.Cancelled;
            paused[id]=0;
        } else if(action==12){
            require(l.state<=State.Awaiting && paused[id]==0,"pause");
            paused[id]=block.timestamp;
        } else if(action==13){
            uint since=paused[id];
            require(since!=0 && block.timestamp<since+48 hours,"expired");
            uint delay=block.timestamp-since;
            if(l.bidEnd>since) l.bidEnd+=delay;
            if(l.revealEnd>since) l.revealEnd+=delay;
            if(l.payEnd>since) l.payEnd+=delay;
            paused[id]=0;
        } else if(action==14){
            require(!counterfeit[id] && (l.state==State.Cancelled || orders[id].stage==Stage.Dispute || orders[id].stage==Stage.Closed),"fake");
            counterfeit[id]=true;
            emit Fake(id,l.seller);
        } else revert("action");
        emit Moderated(id,action,record);
    }
    function expire(uint id) external {
        Lot storage l=lots[id];
        Order storage o=orders[id];
        if(paused[id]!=0){
            require(block.timestamp>=paused[id]+48 hours,"review");
            l.state=State.Cancelled;
            paused[id]=0;
            emit Moderated(id,11,bytes32(0));
        } else {
            require(block.timestamp>=o.due,"early");
            if(o.stage==Stage.Delivered) settle(id,0,0);
            else if(o.stage==Stage.Packing && !o.tracked) settle(id,l.best,20);
            else revert("requires review");
        }
    }
}
