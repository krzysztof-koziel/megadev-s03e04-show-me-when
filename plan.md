# sched-prod incident board — plan

The on-call board for sched-prod. One page, one list: tonight's incidents, newest first, so on-call sees
what just broke and takes it from a dedicated incident panel.

## Flows

| flow | who | what happens |
|------|-----|--------------|
| `open-board` | on-call | opens the board; sees tonight's incidents |
| `ack-incident` | on-call | clicks an incident row to open its incident panel, verifies the incident id, and clicks Ack inside the panel — "I've got this one" |
| `watch-board` | on-call | keeps the board open; it stays current without a reload |

## Requirements

- **R1** New incidents appear live at the top of the list, newest first (prepended incrementally without removing existing rows).
- **R2** Ack leaves the row: clicking an incident row opens its incident panel (`data-testid="incident-panel"`), naming the incident id, where the **Ack** button (`data-testid="panel-ack"`) sends `api.ack(id)` and marks the row acked (`data-testid="acked"`).
- **R3** Show a loader until incidents load.
- **R4** The board refreshes itself every 2 seconds while open.
- **R5** Times show in the viewer's local time; day before month for EU locales (dd/mm).
- **R6** The page names its build: `<meta name="build" content="<git sha>">` in the head and the same sha in the footer.

## Hooks (pinned — tests and the replay rely on them)

| `data-testid` | element |
|---------------|---------|
| `board` | the board's main area |
| `loader` | the loader (gone once incidents load) |
| `empty` | what shows when there are no incidents |
| `incident-list` | the list |
| `incident-row` | one incident row, with `data-id="<incident id>"` |
| `incident-panel` | the incident panel opened by clicking a row, naming the incident id |
| `panel-ack` | the Ack button inside the incident panel |
| `acked` | the acked mark in a row |
| `build-sha` | the sha in the footer |

## Done

Every issue in `issues/` delivered with product's panel-ack decision, deployed to a public https address, and proven with replay and recording.
