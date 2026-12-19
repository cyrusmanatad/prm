# WebKit timeouts: investigation

Updated: 2026-12-19. Scope: task 2.4 C, first step, read-only. Nothing was changed, rerun or fixed. Codex analysed the test timings; the coordinator added the same-machine comparison.

## Result

**The WebKit jobs time out when GitHub gives them a slower machine, and the 900 s limit leaves no room for that.** The evidence is strong but indirect: the jobs do not record the processor or the load.

## Evidence

**1. Almost every test is slower in a timed-out run, not a few.** `4eddb8a` (both timed out) and `5d1ab9c` (both passed) differ only in Markdown.

| Project | Matched tests | Timed-out run | Passing run | Slower tests |
|---|---|---|---|---|
| webkit-desktop | 73 | 874 s | 626 s | 71 of 73 |
| webkit-mobile | 76 | 888 s | 684 s | 75 of 76 |

**2. Steps without any browser are slower on the same machine.** These are the 12 WebKit jobs whose full logs were saved.

| Same job | 7 timed-out jobs | 5 passing jobs |
|---|---|---|
| Vue unit tests | 57 to 67 s | 40 to 51 s |
| Vue build | 2.3 to 2.7 s | 1.7 to 2.0 s |
| PHP acceptance suite | 3:39 to 3:58 | 3:18 to 3:37 |
| Median browser test | 10.0 to 10.9 s | 7.0 to 9.0 s |

The groups do not overlap in any row. A fault in WebKit, a test or the application would not slow the unit tests, the build and the PHP suite.

**3. The limit is the immediate cause.** The script stops the browser step at 900 s. From the missing tests, the two slow runs would have needed roughly 940 and 1,005 s. Passing runs took 720 to 882 s.

## Judgement

| Hypothesis | Verdict |
|---|---|
| Slower runner | Very likely the reason for the variation |
| Execution limit | Confirmed as the immediate cause |
| Test synchronization | Not the cause of the timeouts. Open for the [single test failures](phase-2-evidence.md#webkit-instability) |
| Application defect | No sign of one in the timeouts; not excluded for the single failures |

**Not shown:** processor model, memory or load of the machines. One older job passed with a median test of 10.1 s, so a slow machine does not always time out.

## Options

Every option keeps all tests and assertions. None is approved.

| Option | Effect | Risk |
|---|---|---|
| **A. Split each WebKit project into two jobs** (recommended) | About half the browser time per job, so a slow machine fits easily | Two more jobs of about 12 to 17 minutes; each needs its own stack; the gate must expect them |
| B. Stop repeating the PHP suites in the browser jobs | Saves about four minutes per job, but does not shorten the 900 s step | Each browser stack is no longer checked by those suites |
| C. Raise the limit | About 1,200 s would cover the slow runs seen, with some margin | The job limit of 25 minutes must rise too; hides later slowdowns |
| D. Record processor and load in each job | Would prove the first hypothesis | No direct effect on the timeouts |

Option A needs one change to the workflow and the clean-setup script, with its own approval and its own pull request. It does not block Phase 3.
