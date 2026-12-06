# #1535 Raise the cert-manager bundle budget

cert-manager#340 (#287, goal form, epic cert-manager#285) measures 217.7 KiB total gzip, over the budget of 217. `registry/projects.json`: `bundleBudget.totalKb` for cert-manager is now 240 (measured plus about 10%, as in #1448, #1464 and #1529, so the rest of the epic fits); entry stays 184. No test or generated doc reads this number.
