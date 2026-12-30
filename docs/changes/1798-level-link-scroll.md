# 1798. A link to a level opens the Level page at that level

Links between apps end in `/level#lv<n>`. The browser looked for that item before `GET /api/level` had answered, so the page stayed at the top. The page now scrolls to the item and focuses it when the ladder is first shown; a later refresh does not move the page.
