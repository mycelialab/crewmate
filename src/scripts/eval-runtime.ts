import { runtimeEvalFixtures } from "@/lib/runtime/eval-fixtures";
import { evaluateTaskScenario } from "@/lib/runtime/task-executor";

async function main() {
  const selectedScenarioIds = process.argv.slice(2);
  const scenarios = selectedScenarioIds.length
    ? runtimeEvalFixtures.filter((fixture) => selectedScenarioIds.includes(fixture.scenarioId))
    : runtimeEvalFixtures;

  if (!scenarios.length) {
    console.error("eval: no matching scenarios found");
    process.exit(1);
  }

  let failed = 0;

  for (const scenario of scenarios) {
    const result = await evaluateTaskScenario(scenario);
    printScenarioResult(result);

    if (!result.passed) {
      failed += 1;
    }
  }

  console.log(
    `eval: completed ${scenarios.length} scenario(s), ${scenarios.length - failed} passed, ${failed} failed`,
  );

  if (failed) {
    process.exitCode = 1;
  }
}

function printScenarioResult(result: Awaited<ReturnType<typeof evaluateTaskScenario>>) {
  console.log(`\n[${result.passed ? "PASS" : "FAIL"}] ${result.scenarioId}`);
  console.log(`provider=${result.source}/${result.api} model=${result.model ?? "n/a"}`);
  console.log(
    `tools requested=${result.toolCallsRequested} completed=${result.toolCallsCompleted} failed=${result.toolCallsFailed}`,
  );

  if (result.toolNamesRequested.length) {
    console.log(`tool names=${result.toolNamesRequested.join(", ")}`);
  }

  if (result.failures.length) {
    for (const failure of result.failures) {
      console.log(`failure: ${failure}`);
    }
  }

  if (result.outputText) {
    console.log("response:");
    console.log(indentBlock(result.outputText, 2));
  } else {
    console.log("response: <empty>");
  }
}

function indentBlock(value: string, spaces: number) {
  const prefix = " ".repeat(spaces);
  return value
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
}

main().catch((error) => {
  console.error("eval: fatal error");
  console.error(error);
  process.exit(1);
});
