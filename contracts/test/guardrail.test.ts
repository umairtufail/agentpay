import { expect } from "chai";
import { ethers } from "hardhat";

describe("AgentPayGuardrail", function () {
  async function deployFixture() {
    const [owner, agent, user] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("AgentPayGuardrail");
    const guardrail = await Factory.deploy();
    await guardrail.waitForDeployment();

    return { guardrail, owner, agent, user };
  }

  it("configures an agent with a daily limit and categories", async () => {
    const { guardrail, agent } = await deployFixture();
    const categories = [ethers.encodeBytes32String("eSIMs"), ethers.encodeBytes32String("gift-cards")];

    await expect(guardrail.configureAgent(agent.address, ethers.parseUnits("100", 6), categories))
      .to.emit(guardrail, "AgentConfigured")
      .withArgs(agent.address, ethers.parseUnits("100", 6));

    const status = await guardrail.getAgentStatus(agent.address);
    expect(status.dailyLimit).to.equal(ethers.parseUnits("100", 6));
    expect(status.isPaused).to.equal(false);
    expect(await guardrail.isCategoryAllowed(agent.address, categories[0])).to.equal(true);
  });

  it("approves a purchase within the daily limit", async () => {
    const { guardrail, agent } = await deployFixture();
    const category = ethers.encodeBytes32String("eSIMs");

    await guardrail.configureAgent(agent.address, ethers.parseUnits("100", 6), [category]);

    const approved = await guardrail.validatePurchase.staticCall(
      agent.address,
      ethers.parseUnits("30", 6),
      category,
      "product-123"
    );

    expect(approved).to.equal(true);
    await expect(guardrail.validatePurchase(agent.address, ethers.parseUnits("30", 6), category, "product-123"))
      .to.emit(guardrail, "PurchaseApproved");
  });

  it("blocks a purchase exceeding the daily limit", async () => {
    const { guardrail, agent } = await deployFixture();
    const category = ethers.encodeBytes32String("eSIMs");

    await guardrail.configureAgent(agent.address, ethers.parseUnits("50", 6), [category]);
    await guardrail.validatePurchase(agent.address, ethers.parseUnits("30", 6), category, "p1");

    const approved = await guardrail.validatePurchase.staticCall(
      agent.address,
      ethers.parseUnits("30", 6),
      category,
      "p2"
    );

    expect(approved).to.equal(false);
    await expect(guardrail.validatePurchase(agent.address, ethers.parseUnits("30", 6), category, "p2"))
      .to.emit(guardrail, "PurchaseBlocked")
      .withArgs(agent.address, ethers.parseUnits("30", 6), "Daily limit exceeded");
  });

  it("blocks a purchase in a non-whitelisted category", async () => {
    const { guardrail, agent } = await deployFixture();
    const category = ethers.encodeBytes32String("eSIMs");

    await guardrail.configureAgent(agent.address, ethers.parseUnits("100", 6), [category]);

    const approved = await guardrail.validatePurchase.staticCall(
      agent.address,
      ethers.parseUnits("10", 6),
      ethers.encodeBytes32String("crypto"),
      "product-456"
    );

    expect(approved).to.equal(false);
  });
});
