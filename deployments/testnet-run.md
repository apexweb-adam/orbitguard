# OrbitGuard testnet run 2026-12-17T08:13:07Z

Contract: [CAAH5B5Z6RHTUTZQKLHGAXNOYV54J2WH7HLGWPNMLKJAGORY4FJD3VK4](https://stellar.expert/explorer/testnet/contract/CAAH5B5Z6RHTUTZQKLHGAXNOYV54J2WH7HLGWPNMLKJAGORY4FJD3VK4)  
Token: native XLM SAC `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`  
Owner `GBZABTSDQZEDJ6BMXQEB6ITE7WCSYWNSQ3GIXKKNLICPAMKR2S7YABEB`, agent `GASM6RAOAQLIE437KCQ5ENDCBO4LXKWH5CIFJ5PK4LLNHK3APYQ3IBBN`, allowed payee `GAZSM6I6TP2IE6PPUOHKM7XGNNIFP65HUVOUQ4VUZM3TIE6WSZR7UUDQ`, unlisted payee `GAXSYDVVHEIPQDYLUJEF3MWF5ZCD6Z7JSK4RMDQWJDDHQXEF3B5BFLFG` (throwaway testnet accounts).

Policy: payee cap 2 XLM per payment and 5 XLM per day, daily budget 6 XLM, expires in 7 days.

| step | result | tx / detail |
|---|---|---|
| deploy | ok | [d3495994e938...](https://stellar.expert/explorer/testnet/tx/d3495994e938a9e31c63b3a0f2797c4b1cfd6bb8d9ed164e117066397651f12c) contract=CAAH5B5Z6RHTUTZQKLHGAXNOYV54J2WH7HLGWPNMLKJAGORY4FJD3VK4 |
| init | ok | [aafa2ea32c52...](https://stellar.expert/explorer/testnet/tx/aafa2ea32c52e5412d0607a8fb004665ebad7f19502967e1de56e57e97eac24b) result=null |
| owner-approve-10xlm | ok | [7ebac04f30f2...](https://stellar.expert/explorer/testnet/tx/7ebac04f30f2fbb5da1bbfb4248cc51a2b1aa3092d399466a88f70dd54bbe290) result= |
| grant | ok | [266882ffcb2f...](https://stellar.expert/explorer/testnet/tx/266882ffcb2fabf864dd2c001712199e80526062b5010e5a4639e25fc3a0b6df) result= |
| check-1xlm | ok | result="50000000" |
| pay-1xlm | ok | [176365d7777a...](https://stellar.expert/explorer/testnet/tx/176365d7777a665d3b4140569df4a6021cca7bbd1c2ce26eb150b252ba76df65) result="50000000" |
| pay-2xlm | ok | [ad1815e191a4...](https://stellar.expert/explorer/testnet/tx/ad1815e191a433daa5c43f1d3926e5a861943e165b45034d1da0f506ba2e8816) result="30000000" |
| pay-3xlm-over-cap | refused | Error(Contract, #6) (rejected in simulation, nothing sent) |
| pay-unlisted-payee | refused | Error(Contract, #5) (rejected in simulation, nothing sent) |
| pay-2xlm-again | ok | [2ca58e9ffa43...](https://stellar.expert/explorer/testnet/tx/2ca58e9ffa43e03eed0bb2e59a7f31736d63636529130c721a028cb203901dc5) result="10000000" |
| pay-1xlm-payee-day | refused | Error(Contract, #7) (rejected in simulation, nothing sent) |
| usage | ok | result={"day_start":1797465600,"per_merchant":{"GAZSM6I6TP2IE6PPUOHKM7XGNNIFP65HUVOUQ4VUZM3TIE6WSZR7UUDQ":"50000000"},"spent_today":"50000000"} |
| revoke | ok | [90124704a5b5...](https://stellar.expert/explorer/testnet/tx/90124704a5b528bf86f2ba15c62f0fb22e86b542824847738ee2af2578be635f) result=null |
| pay-after-revoke | refused | Error(Contract, #3) (rejected in simulation, nothing sent) |
