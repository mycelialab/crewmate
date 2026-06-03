import { claimNextQueuedTaskRun, executeQueuedTaskRun } from "@/lib/runtime/task-executor";

const loopDelayMs = 2000;
const runOnce = process.argv.includes("--once");

async function main() {
  if (runOnce) {
    const processed = await drainQueuedTasks();
    console.log(`worker:once processed ${processed} task run(s)`);
    return;
  }

  console.log("worker: polling for queued task runs");

  while (true) {
    const processed = await drainQueuedTasks();

    if (!processed) {
      await sleep(loopDelayMs);
    }
  }
}

async function drainQueuedTasks() {
  let processed = 0;

  while (true) {
    const claimedTask = await claimNextQueuedTaskRun();

    if (!claimedTask) {
      return processed;
    }

    console.log(`worker: claimed ${claimedTask.id} (${claimedTask.title})`);

    const result = await executeQueuedTaskRun(claimedTask.id);

    console.log(`worker: finished ${claimedTask.id} with status ${result?.status ?? "unknown"}`);
    processed += 1;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((error) => {
  console.error("worker: fatal error");
  console.error(error);
  process.exit(1);
});
