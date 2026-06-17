import { ethers } from "hardhat";

async function main() {
  const Factory = await ethers.getContractFactory("AgentPayGuardrail");
  const guardrail = await Factory.deploy();
  await guardrail.waitForDeployment();

  console.log(`AgentPayGuardrail deployed to ${await guardrail.getAddress()}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
