# Leveler for Twitch — notes

All items from the 0.1.0 testing round are done (see README.md, Changes in 0.2.0).

## Regenerating the test media (if /tmp is empty)
```
ffmpeg -f lavfi -i "color=c=gray:s=320x180:d=8:r=5" -f lavfi -i "sine=frequency=440:duration=8" \
  -filter_complex "[1:a]volume='if(lt(mod(t,2),1),0.9,0.03)':eval=frame[a]" -map 0:v -map "[a]" \
  -c:v libvpx -b:v 50k -c:a libvorbis -shortest -y /tmp/loudquiet.webm
ffmpeg -f lavfi -i "color=c=gray:s=160x90:d=20:r=5" -f lavfi -i "sine=frequency=440:duration=20" \
  -filter_complex "[1:a]volume=0.03[a]" -map 0:v -map "[a]" -c:v libvpx -b:v 30k -c:a libvorbis -shortest -y /tmp/quiet.webm
```

## Next version

- (Done in 1.3.3) Export / import settings.
- (Done in 1.3.6) Add a timestamp to the exported settings file name (e.g. leveler-for-twitch-settings-2026-10-24_14-30.json).
