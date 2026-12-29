# 1809. autodeploy goes on when GitHub rejects the ops token

- When GitHub answers 401 or 403 to the CI state request with the ops token, `deploy/autodeploy.sh` asks once more without it. The repos are public, so the CI state can still be read and a green commit is deployed.
- The journal line and the signal then say "ops token rejected (HTTP 401)" and name the SSM parameter to replace. Before, an expired token stopped the deploys of all 13 repos with only "could not read the CI state".
- Without the token the limit is 60 calls an hour for the whole server, so the token still has to be replaced soon. In a private repo the second call fails too, and the message names the token.
- The deployment record on GitHub needs the token, so it is skipped until then, as before.
