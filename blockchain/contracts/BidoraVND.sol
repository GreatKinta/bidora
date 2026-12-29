// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Bidora.sol";


/// Local simulation. The demo bank reserve and auction balances change atomically.
contract DemoBank {
    mapping(address => uint) public available;
    struct Request { address owner; uint amount; bool cashOut; uint8 status; }
    address public immutable escrow;
    address public immutable admin;
    uint public count;
    mapping(uint => Request) public requests;
    mapping(address => uint) public pending;
    mapping(address => uint) private spent;

    event Requested(uint indexed number, address indexed owner, uint amount, bool cashOut);
    event Reviewed(uint indexed number, bool approved);

    constructor(address operator) {
        escrow = msg.sender;
        admin = operator;
    }
    event Debited(address indexed buyer, uint amount);
    event Credited(address indexed owner, uint amount);

    // Only the immutable auction can debit its caller for a deposit or winning price.
    function collect(address buyer, uint amount) external {
        require(msg.sender == escrow, "escrow only");
        require(available[buyer] >= amount, "insufficient VND");
        available[buyer] -= amount;
        emit Debited(buyer, amount);
    }
    function credit(address owner, uint amount) external {
        require(msg.sender == escrow, "escrow only");
        available[owner] += amount;
        emit Credited(owner, amount);
    }

    mapping(address => uint) private redeemed;
    function bank(address owner) public view returns (uint) {
        return 100_000_000 + redeemed[owner] - spent[owner];
    }
    function request(uint amount, bool cashOut) external {
        require(amount > 0 && pending[msg.sender] == 0 && msg.sender != admin, "invalid request");
        if (cashOut) {
            require(available[msg.sender] >= amount, "insufficient VND");
            available[msg.sender] -= amount;
        }
        else {
            require(bank(msg.sender) >= amount, "bank balance");
            spent[msg.sender] += amount;
        }
        pending[msg.sender] = ++count;
        requests[count] = Request(msg.sender, amount, cashOut, 1);
        emit Requested(count, msg.sender, amount, cashOut);
    }
    function review(uint number, bool approved) external {
        Request storage r = requests[number];
        require(msg.sender == admin && r.status == 1, "review");
        r.status = approved ? 2 : 3;
        delete pending[r.owner];
        if (r.cashOut) {
            if (approved) {
                redeemed[r.owner] += r.amount;
            } else available[r.owner] += r.amount;
        } else if (approved) available[r.owner] += r.amount;
        else spent[r.owner] -= r.amount;
        emit Reviewed(number, approved);
    }
}

contract BidoraVND is Bidora {
    DemoBank public immutable ledger;
    constructor(address operator,address service,address fund) Bidora(operator,service,fund) {
        ledger = new DemoBank(operator);
    }
    function _take(uint amount,bool) internal override {
        require(msg.value == 0, "VND only");
        ledger.collect(msg.sender, amount);
    }
    function _payOut(uint amount) internal override {
        ledger.credit(msg.sender, amount);
    }
}
