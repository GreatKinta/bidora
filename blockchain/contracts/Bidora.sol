// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Sealed first-price auctions. No iteration over bidders at finalization.
contract Bidora {
    address public immutable admin;
    address public immutable registrar;
    address public immutable treasury;
    uint public count;
    uint public penalties;
    mapping(address => bool) public verified;
    mapping(bytes32 => bool) public used;
    mapping(bytes32 => uint) public latest;
    mapping(address => uint) public balance;

    enum State { Live, Awaiting, Sold, Failed }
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
        require(verified[seller] && floor>deposit && deposit>0,"terms");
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
    function commit(uint id,bytes32 digest) external payable {
        Lot storage l=lots[id];
        require(verified[msg.sender] && msg.sender!=l.seller,"ineligible");
        require(block.timestamp<l.bidEnd && msg.value==l.deposit,"time or deposit");
        require(digest!=0 && offers[id][msg.sender].order==0,"duplicate");
        offers[id][msg.sender]=Offer(digest,++l.bids,false,false);
        emit Committed(id,msg.sender);
    }
    function reveal(uint id,uint price,bytes32 salt) external {
        Lot storage l=lots[id];
        Offer storage o=offers[id][msg.sender];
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
        require(id>0 && id<=count && block.timestamp>=l.revealEnd,"not ready");
        bool first=l.state==State.Live;
        if(first){
            uint fees=(l.bids-l.opened)*l.deposit;
            penalize(fees);
            l.state=l.opened>0?State.Awaiting:State.Failed;
            emit Finalized(id,l.winner,l.best,fees);
        }
        if(l.state==State.Awaiting && block.timestamp>=l.payEnd){
            l.state=State.Failed;
            penalize(l.deposit);
            emit Defaulted(id,l.winner,l.deposit);
        } else require(first,"nothing due");
    }
    function pay(uint id) external payable {
        Lot storage l=lots[id];
        if(l.state==State.Live) finalize(id);
        require(l.state==State.Awaiting && msg.sender==l.winner && block.timestamp<l.payEnd,"not payable");
        require(msg.value==l.best-l.deposit,"amount");
        l.state=State.Sold;
        balance[l.seller]+=l.best;
        emit Paid(id,msg.sender,l.best);
    }
    function refund(uint id) external {
        Lot storage l=lots[id];
        Offer storage o=offers[id][msg.sender];
        if(l.state==State.Live) finalize(id);
        require(o.revealed && !o.refunded && l.winner!=msg.sender,"no refund");
        o.refunded=true;
        balance[msg.sender]+=l.deposit;
        emit Refunded(id,msg.sender,l.deposit);
    }
    function withdraw() external {
        uint amount=balance[msg.sender];
        require(amount>0,"empty");
        balance[msg.sender]=0;
        (bool ok,)=payable(msg.sender).call{value:amount}("");
        require(ok,"transfer");
        emit Withdrawn(msg.sender,amount);
    }
}
