// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

contract AgentPayGuardrail is Ownable, Pausable {
    struct AgentConfig {
        uint256 dailyLimit;
        uint256 spentToday;
        uint256 lastReset;
        mapping(bytes32 => bool) allowedCategories;
        bool paused;
    }

    mapping(address => AgentConfig) private agents;
    mapping(address => bool) public authorizedAgents;

    event PurchaseApproved(address indexed agent, uint256 amount, string productId, bytes32 category);
    event PurchaseBlocked(address indexed agent, uint256 amount, string reason);
    event AgentConfigured(address indexed agent, uint256 dailyLimit);
    event CategoryUpdated(address indexed agent, bytes32 category, bool allowed);

    modifier onlyAuthorized() {
        require(authorizedAgents[msg.sender] || msg.sender == owner(), "Not authorized");
        _;
    }

    constructor() Ownable(msg.sender) {}

    function authorizeAgent(address agent) external onlyOwner {
        authorizedAgents[agent] = true;
    }

    function revokeAgent(address agent) external onlyOwner {
        authorizedAgents[agent] = false;
    }

    function configureAgent(
        address agent,
        uint256 dailyLimit,
        bytes32[] calldata categories
    ) external onlyOwner {
        AgentConfig storage config = agents[agent];
        config.dailyLimit = dailyLimit;
        config.lastReset = block.timestamp;
        config.paused = false;

        for (uint256 i = 0; i < categories.length; i++) {
            config.allowedCategories[categories[i]] = true;
            emit CategoryUpdated(agent, categories[i], true);
        }

        emit AgentConfigured(agent, dailyLimit);
    }

    function setCategory(address agent, bytes32 category, bool allowed) external onlyOwner {
        agents[agent].allowedCategories[category] = allowed;
        emit CategoryUpdated(agent, category, allowed);
    }

    function validatePurchase(
        address agent,
        uint256 amount,
        bytes32 category,
        string calldata productId
    ) external onlyAuthorized whenNotPaused returns (bool) {
        AgentConfig storage config = agents[agent];

        if (config.paused) {
            emit PurchaseBlocked(agent, amount, "Agent paused");
            return false;
        }

        if (!config.allowedCategories[category]) {
            emit PurchaseBlocked(agent, amount, "Category not allowed");
            return false;
        }

        if (block.timestamp >= config.lastReset + 1 days) {
            config.spentToday = 0;
            config.lastReset = block.timestamp;
        }

        if (config.spentToday + amount > config.dailyLimit) {
            emit PurchaseBlocked(agent, amount, "Daily limit exceeded");
            return false;
        }

        config.spentToday += amount;
        emit PurchaseApproved(agent, amount, productId, category);
        return true;
    }

    function getAgentStatus(address agent) external view returns (
        uint256 dailyLimit,
        uint256 spentToday,
        uint256 remaining,
        uint256 lastReset,
        bool isPaused
    ) {
        AgentConfig storage config = agents[agent];
        uint256 remainingToday = config.dailyLimit > config.spentToday
            ? config.dailyLimit - config.spentToday
            : 0;

        return (config.dailyLimit, config.spentToday, remainingToday, config.lastReset, config.paused);
    }

    function isCategoryAllowed(address agent, bytes32 category) external view returns (bool) {
        return agents[agent].allowedCategories[category];
    }

    function emergencyPauseAgent(address agent) external onlyOwner {
        agents[agent].paused = true;
    }

    function emergencyUnpauseAgent(address agent) external onlyOwner {
        agents[agent].paused = false;
    }
}
