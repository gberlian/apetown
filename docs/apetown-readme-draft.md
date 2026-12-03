<p align="center">
  <img src="docs/branding/apetown-sun.svg" width="220" alt="Apetown">
</p>

<h1 align="center">Apetown</h1>

<p align="center">
  Your projects keep moving while you are away.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT"></a>
  <a href="https://bun.sh"><img src="https://img.shields.io/badge/runtime-Bun-black" alt="Runtime: Bun"></a>
  <img src="https://img.shields.io/badge/coin-launching%20on%20pump.fun-orange" alt="Coin: launching on pump.fun">
</p>

<p align="center">
  Coin: launching on pump.fun
  <!-- COIN_ADDRESS: set when the solana project delivers it -->
</p>

Every project is a folder with one file, `GOALS.md`: the results you want, why each one matters, a plan of small cards under it, and a check that proves the result holds. The board shows all your projects on one page.

Each project has its own agent. When you write to it, or once an hour on its own, it reads the project, takes the next card and works on it. Small steps it does itself. Long ones, like research or a large piece of code, it sends to a worker with a test the result must pass, then checks what comes back before it marks the card done.

When the agent needs your judgement, the question waits in one inbox with its options. Everything it does is files and commits in a repository you own.

## Quick start

```sh
git clone https://github.com/gberlian/apetown.git && cd apetown && bash install.sh
```

On Windows: `git clone https://github.com/gberlian/apetown.git; cd apetown; powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1`.

The board opens at `http://localhost:5195/board`. Choose **New project**, write the mission in one line, pick Claude or Codex (your own login), and the agent starts on the first card.
