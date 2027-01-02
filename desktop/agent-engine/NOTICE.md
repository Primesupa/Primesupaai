# Attribution

The modules in this folder port the engineering concepts of **BUA Dive** (https://github.com/AliSharjeell/BUADive) to JavaScript for Supacactus inside Primesupa:
the execution gate (`gate.rs`), steering hub (`steer.rs`), settle detector and tick filters (`settle.rs`), verification evidence ladder (`verify.rs`),
eased relative cursor motion and drag kick (`input.rs`, `input/windows.rs`), local reflex commands (`local.rs`), session chain and recall
(`session_chain.rs`, `session_recall.rs`) and the agent harness loop (`harness.rs`).

They are re-implementations in a different language for a different runtime, not copies of the Rust source. BUA Dive is MIT licensed:

    MIT License
    Copyright (c) 2026 Ali Sharjeel

    Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files
    (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge,
    publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so,
    subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or
    substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.

BUA Dive is a technical reference only. The product is Primesupa and the agent is Supacactus; nothing here is user-facing.
