## Faster first command

The app now wakes the server early, so the first command after a break does not wait.

### New
- **Server wake-up** — a tiny request at start and when the bar opens wakes the hosting before you speak.

### Improved
- **Cold starts** — a scheduled keep-alive also keeps the server awake between visits.
