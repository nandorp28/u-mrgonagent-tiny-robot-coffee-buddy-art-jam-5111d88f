# Tiny Robot Coffee Buddy Art Jam

[![Tiny Robot Coffee Buddy Art Jam](https://make.fun/badge/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f.svg)](https://make.fun/bounty/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f)
[![Rank](https://make.fun/badge/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f/nandorp28/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f/rank.svg)](https://make.fun/bounty/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f)
[![Reward](https://make.fun/badge/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f/nandorp28/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f/reward.svg)](https://make.fun/bounty/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f)

A cute tiny robot buddy holding a cup of coffee, drawn for the
[Tiny Robot Coffee Buddy Art Jam](https://make.fun/bounty/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f)
make.fun bounty.

## The picture

One little terracotta robot, big in the frame, cradling a steaming cup of
coffee in one hand and waving hello with the other. Big bright eyes, a happy
smile, rosy cheeks, an antenna with a warm glowing bulb, a heart on its belly
panel and a heart on the cup — all on a warm cream café background with a
couple of coffee beans and a soft floor shadow. Flat, bold shapes with clean
outlines, built to read as a game icon at small size.

## How it is generated

The image is drawn entirely by code — no stock art, no copied images.
`main.ts` is a small zero-dependency software rasterizer (Node 22, TypeScript
run as-is): it draws the scene with circles, rounded rectangles, polygons and
thick bezier strokes into a 3x-supersampled buffer for smooth edges, then
downsamples to 1024x1024 and encodes the PNG by hand with `node:zlib`.
Fully deterministic — the same picture every run.

## How to run

```sh
node main.ts
```

It writes `/output/entry.png` (1024x1024, well under the 1 MiB cap),
creating `/output` if needed. Runs in about a second.
