# 1831. The notification tag reaches the browser

`pushPayload` already sent `tag`, but the service worker dropped it. It is now passed to `showNotification`, so a repeated push with the same tag replaces the earlier notification.
