# EXP-001 · Vault v1 (exploratory pilot)

Does immediate treasure disclosure increase accuracy relative to end-of-run disclosure? Both give immediate hit feedback. Randomize timing once per pilot run; arcade is always immediate and excluded. Primary contrast: mean 40-choice accuracy in immediate minus delayed pilot runs, not a comparison of p-values. Report incomplete runs separately. Repeat players, self-selection and missing runs prevent population inference. No central collection, preregistration or PK claim.

Unlike the board-game protocol in GOALS.md, this fast local task uses Web Crypto after each choice, not a public beacon. Use a fresh fair bit for side and a separate uniform ticket in 0…999 (reject 32-bit values outside the largest complete multiple). Record both even on misses. Gem weights: 600/250/100/40/9/1. Only hits pay. Hide delayed gem identities until completion, including in collection and export UI. Browser storage is inspectable, not a seal. No cash value or purchases.

Keep each run locally under its own key, including interrupted runs. Export JSON after play. A single-run upper tail is descriptive under independent fair guesses, not corrected for repeated attempts. A confirmatory study would need consent, participant-level assignment, attrition rules, sample size and an analysis plan fixed in advance.
