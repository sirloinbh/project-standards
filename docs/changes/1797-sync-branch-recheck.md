# 1797. The sync checks the branch again before it overwrites it

The sync listed the commits of an open sync PR, built its own commit, and then forced the branch to it. A commit pushed in between was lost and the run said `updated`. Now it reads the branch once more right before the update. When the head is not the listed one, it leaves the branch, writes a comment on the PR and reports `kept`.

GitHub has no compare-and-set for a forced update, so a push in the moment between these two calls can still be lost.
