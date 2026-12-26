# Combat audio

`src/audio/combat.wav` is a mono, 24 kHz, 16-bit PCM audio sprite. Vite fingerprints it and the PWA precaches it. The game loads and decodes the bank once per Web Audio context. The runtime needs no ElevenLabs credentials or network access to ElevenLabs.

`src/systems/CombatSamples.ts` lists the start and length in milliseconds and the gain for each clip. Leave 12 ms of silence between clips when repacking. Trim any leading silence, fade the edges to zero and check repeated fire against the weapon cooldown. Run `npm test` to check the WAV and the playback routes.

Use `EnemyFireRequest.sound` to identify the gun even when several enemies share a projectile texture. `SoundManager` handles throttling, the SFX bus and synthesis during loading or on failure. A fan plays once per volley. Timed bursts play once per round. Player guns have separate cooldowns from enemy guns.

## Sources

The following original ElevenLabs Sound Effects v2 takes were layered, retimed, filtered and levelled for the game. Each row identifies a region of `combat.wav` by its clip key. The generation IDs follow the order of the layers, including repeats for echoes.

| Clip | ElevenLabs generation IDs |
| --- | --- |
| `pistol` | `w558FzgD6cx22mMDVda5`, `WxYR1cX2v2WXRX3Fbe7s`, `YwAylmJv7PTGX7cBAVk2` |
| `shotgun` | `08r4Ra8Ugum4Mw3KPNp5`, `SQFWW82hSbwmPsPhUn77`, `ibilxnufBEcmed4VW1PL`, `JdI9sbapeoUjG0qjcYkC`, `aKLZkg6y0JIXX8oKJJc9` |
| `rocket` | `epUDaWAd0A256yRnSmNW`, `PQv8l2u6Tvq5Nrrpls0z`, `x6RUKzrudKLGKRnsJL8P`, `qnXMngzy9VwEkhbBEqmQ` |
| `laser` | `WFTBwn6lj8nLCsG4q76X`, `YVfmgFdvToTGUuw0554P`, `1dhABXt5fczAMvvbYjvO` |
| `melee` | `ziPvHsgrTN8tmLXjEC3x`, `k3hdEPH4zrXom8Exmi8U`, `TdO6sxsIgzrgynFVcT8p` |
| `grenade` | `fDZcsSkLX6qnAPvLLSux`, `0yKrpWVMFl1cb360yr8i`, `MgOWNHjk7JtH0uV6agG6` |
| `sonar` | `BRi2H0uvF2BsCVIHILXg`, `tIw8WBleM2ZYoFHxBXLk`, `7CGg52O8mKIKQmpCc2qA`, `jmhbtzy45uibD5BlHMgV`, `7CGg52O8mKIKQmpCc2qA` |
| `rifle` | `JdI9sbapeoUjG0qjcYkC`, `ZoGgWTYAbqmBYI0RlseH`, `Npt7H7jZIe4pbqZX2o6O` |
| `sidearm` | `QNoDc9dflyMZ0mCnu2WR`, `0yKrpWVMFl1cb360yr8i` |
| `sniper` | `ZoGgWTYAbqmBYI0RlseH`, `JbP1I3d1HrnefmMnZgCc`, `n4QKJ9o40u4LZWPcgPIL`, `ZoGgWTYAbqmBYI0RlseH` |
| `turret` | `AUTXXC8iPMozX4mSxIot`, `aDPyTKO3lPfUMrYxGyUG` |
| `drone` | `NzBhXKI8O1wmar8Jcv47`, `1dhABXt5fczAMvvbYjvO`, `YwAylmJv7PTGX7cBAVk2` |
| `walker` | `BaoqRo86OkcKFdIlxqBA`, `BNlPAp4SogSKFUgUmDuJ`, `eR35R5J100EHxfeLoeRo` |
| `stomp` | `cKMITSKK3Ha039qSjzcQ`, `OhJzpNXV5rnkUn7yHBaW`, `GE0wiAx3E2ImutRXyHtQ`, `SHtCBLKMCkjNoig2cfWh` |
| `shield` | `GE0wiAx3E2ImutRXyHtQ`, `Opm36xQSonVzjiFsmsIz`, `FetYjwkKvujCUp4oZrTn` |
| `orb` | `aLJwur6Tg7g1ZhENyzss`, `jmhbtzy45uibD5BlHMgV`, `KaI98Yyl6i5fhCgG25Wb` |
| `dive` | `sxKphMQD6elFYe0lmyWc`, `2czWycTps0tpBy0dc7hB`, `tIw8WBleM2ZYoFHxBXLk` |
| `arc` | `hrOjYdfoGjyoASp3bt1G`, `2czWycTps0tpBy0dc7hB` |
| `cannon` | `jY4GPF1HzoHfvqO5B6zl`, `f1fVqzAq4h4EUbhvVKxM`, `iH2miNzOSvJfCRkuaKGH` |
| `mortar` | `7CGg52O8mKIKQmpCc2qA`, `lVwNwBUjoEnYbZo6CGRh`, `aLJwur6Tg7g1ZhENyzss` |
| `ram` | `TUR0GQw5I0PnVz8ap2XT`, `SHtCBLKMCkjNoig2cfWh`, `iH2miNzOSvJfCRkuaKGH` |
| `charge` | `DehGMqxKQQP3KR1PF9Jd`, `MiDnqiOugOgcwLBBbPzE` |
| `beam` | `oVDbTidZbYPfmkSuj0nH`, `FUr5rOtjlgy0ELfOfLSI`, `96O3lS74k5MmNmd9BG47`, `0Sl3KTQtjxAf6TYSVzzP`, `2czWycTps0tpBy0dc7hB` |
| `claw` | `g28fYCrMHtApIF72VUJ8`, `OhJzpNXV5rnkUn7yHBaW`, `GE0wiAx3E2ImutRXyHtQ`, `PQv8l2u6Tvq5Nrrpls0z` |
| `missile` | `qnXMngzy9VwEkhbBEqmQ`, `gilXEzOIL7bdqJjKaEMe`, `qjwz35zZRgFTfUbmL1Xk` |
| `fireball` | `mssDSaCGsCjv4noqsCVc`, `IiT9Y2P3i2x16JxmErWl`, `2czWycTps0tpBy0dc7hB` |
| `drop` | `k6WKamsBrynFxLETSSEy`, `mfRmVoPEr1wcdGT93x7U`, `fDZcsSkLX6qnAPvLLSux` |
| `abyss` | `ZROEc1lWoA1FXGKASJoW`, `Ln9ypTjczsbgFO7iNd3q`, `96O3lS74k5MmNmd9BG47`, `tIw8WBleM2ZYoFHxBXLk`, `iEOBiuQBO4J7CCLSThGO` |
| `burst` | `BNlPAp4SogSKFUgUmDuJ`, `Npt7H7jZIe4pbqZX2o6O`, `AaxopxhxRh0IKORwg49g` |
| `blast` | `PP4sJJ0PFqxnQKh3tapL`, `sBYJqafjP63RKugVIWoi`, `JyuCF7WW4FzkvzoTKZRP` |
| `explosion` | `rszaQWr2fhgkKMPdegYk`, `f1fVqzAq4h4EUbhvVKxM`, `PP4sJJ0PFqxnQKh3tapL`, `n4QKJ9o40u4LZWPcgPIL`, `VlTiIIu98oLP5DB4j3Pz` |
| `strike` | `MgOWNHjk7JtH0uV6agG6`, `0yKrpWVMFl1cb360yr8i`, `eiJ6p9rCECqapGHBtMx7` |
| `bolt` | `0yKrpWVMFl1cb360yr8i`, `FetYjwkKvujCUp4oZrTn`, `iH2miNzOSvJfCRkuaKGH` |
| `orbFan` | `tIw8WBleM2ZYoFHxBXLk`, `aLJwur6Tg7g1ZhENyzss`, `ooxBJnxmFIWtk3n78BvX`, `x6RUKzrudKLGKRnsJL8P` |
