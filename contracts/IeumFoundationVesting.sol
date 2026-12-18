// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title 이음 재단 물량 잠금(베스팅)
/// @notice 이 계약에 들어온 IEUM은 정해진 해제 시각(schedule)마다 같은 몫씩만 꺼낼 수 있다.
///         꺼낸 코인은 받는 주소(beneficiary)로만 간다. 관리자 기능·일정 변경·받는 주소 변경은 없다.
contract IeumFoundationVesting {
    /// 받는 주소: 재단 ieum1 계정의 계약용 별칭 주소(ieum_pqEvmAddress). 재단 ieum1 키로만 움직인다.
    address public immutable beneficiary;
    /// 해제 시각(유닉스 초, 오름차순). 시각 하나가 지날 때마다 전체의 1/n이 풀린다.
    uint64[] private schedule;
    /// 지금까지 꺼낸 양(wei).
    uint256 public released;

    event Released(uint256 amount, uint256 unlockedSteps);

    error BadSchedule();
    error NotBeneficiary();
    error NothingToRelease();
    error TransferFailed();

    constructor(address beneficiary_, uint64[] memory schedule_) {
        if (beneficiary_ == address(0) || schedule_.length == 0 || schedule_.length > 240) revert BadSchedule();
        for (uint256 i = 1; i < schedule_.length; i++) if (schedule_[i] <= schedule_[i - 1]) revert BadSchedule();
        beneficiary = beneficiary_;
        schedule = schedule_;
    }

    /// 입금은 그냥 보내면 된다(일반 송금도 잔액으로 잡힌다).
    receive() external payable {}

    function scheduleLength() external view returns (uint256) { return schedule.length; }
    function scheduleAt(uint256 i) external view returns (uint64) { return schedule[i]; }
    function fullSchedule() external view returns (uint64[] memory) { return schedule; }

    /// 지금까지 들어온 전체 양 = 현재 잔액 + 이미 꺼낸 양.
    function totalAllocation() public view returns (uint256) { return address(this).balance + released; }

    /// 시각 t까지 지난 해제 시각 수.
    function unlockedSteps(uint64 t) public view returns (uint256 n) {
        uint256 len = schedule.length;
        while (n < len && schedule[n] <= t) n++;
    }

    /// 시각 t까지 풀린 전체 양(꺼낸 양 포함). 마지막 해제 시각이 지나면 전부.
    function vestedAmount(uint64 t) public view returns (uint256) {
        return totalAllocation() * unlockedSteps(t) / schedule.length;
    }

    /// 지금 꺼낼 수 있는 양.
    function releasable() public view returns (uint256) {
        return vestedAmount(uint64(block.timestamp)) - released;
    }

    /// 아직 잠긴 양.
    function lockedAmount() external view returns (uint256) {
        return totalAllocation() - vestedAmount(uint64(block.timestamp));
    }

    /// 풀린 몫을 받는 주소로 보낸다. 받는 주소만 부를 수 있다.
    function release() external {
        if (msg.sender != beneficiary) revert NotBeneficiary();
        uint256 amount = releasable();
        if (amount == 0) revert NothingToRelease();
        released += amount;
        (bool ok, ) = beneficiary.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Released(amount, unlockedSteps(uint64(block.timestamp)));
    }
}
