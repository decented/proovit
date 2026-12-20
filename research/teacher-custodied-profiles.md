# Teacher-custodied profiles

**Local implementation, 18 December 2026.** A teacher or co-op organiser can run a session without issuing child credentials. The browser stores the register and the learning history for each alias. One local adult PIN opens the controls on that browser. Anyone with the PIN can see all keepers there. Aliases on the start screen are selectable by anyone using the game.

For the proposed next steps beyond one browser, see [known groups on local devices and networks](local-community-strategy.md). The proposed hub shares a project only.

## Start a group

1. On a new device, choose **Set up a group**. On a device with keepers, open **Grown-ups → Sections → Groups**. Set or enter the local PIN.
2. Name the group. Use aliases that can be shown together on screen. Choose existing keepers or enter new ones, one per line. Choose a practice focus for seven days.
3. At handover, save the current job and return to the keeper picker. Check the group and keeper before playing. A suitable activity can use the focus on the farm or in another world. A decline rests it for the day.
4. Read **Group practice note**. Names open individual weekly notes and maths maps. A blank entry can mean no recorded opportunity. Keep printed notes private.
5. Moving a keeper between groups requires an explicit choice. A new group’s window starts at the later of its start and the keeper’s joining time. Leaving or removing a group preserves individual work. Deleting a keeper is a separate operation.

[Classroom guide](../site/schools/index.html) · [Register and migration](../game/src/core/scheduler/groupFocus.ts) · [Atomic changes](../game/src/app/persistence/practiceRegister.ts) · [Group note](../game/src/app/shell/parent/groupNote.ts)

## Optional co-op in the local development build

In the group editor, open the co-op and choose whether each keeper should follow an individual maths plan. A new group that opens the co-op defaults to individual plans. The shelf appears below the world map. Fixed seed varieties, spare kits and machine designs can be copied by any group member. No names, chat or learning records travel with them. Anyone able to select a keeper can use that keeper’s shelf. Disabling sharing clears the shelf while leaving accepted copies in individual saves. A keeper backup excludes the group shelf.

## What can move

Use a school-approved handover process. A teacher can give a family a printed individual note if they only need examples. For continuity, select **one** keeper and choose **Back up or restore a keeper**. The file and separate recovery code give access to the whole selected record, including saved work and settings. Anyone with both can read it or restore a copy. A nickname is visible to other players on the destination device.

The recipient opens **Restore a keeper**, proves access to the local adult controls and selects **Check file**. Check the alias and creation date. **View progress** shows the record as it stood on that date. Returning to the preview and closing it leaves local keepers unchanged. **Restore as new keeper** creates a separate copy, which the next teacher can assign to a group. Copies can diverge. Keep the old device intact until the recipient checks the new copy.

The group register, device PIN, AI configuration, household money settings and shared adult practice stay behind. No file is uploaded. The app has no lost-code recovery, automatic deletion of other copies or remote revocation. A change to an old installation cannot erase a file already shared.

## Decisions for this release

The original March proposal placed a register under a verified teacher credential and envisaged a QR handover. This release implements the classroom workflow locally. The following decisions also define the boundary of a future sign-in integration.

| Question | Current decision |
|---|---|
| Who controls the register? | The adult with access to this browser’s PIN. A successful local check makes no identity, parenthood or age claim. |
| Who gets a child identity? | No child account or key is required. Each keeper has a local identifier and a visible alias. Restoring creates a fresh identifier. |
| What can a family see? | A printed individual note or the dated view of a single encrypted file. Never grant access to the class register to show one pupil’s work. |
| What happens on a move? | Confirm same-device group reassignment or make a separate copy for another device. No automatic reconciliation or deletion of records. |
| What if verification fails? | The adult control stays closed. Keep ordinary play available. A bad file or a failed restore leaves the existing keepers intact. |
| What gets cached? | The static game, worksheets and file reader. No identity library, remote token, class data or recovery code enters the service-worker file cache. |

A future connected service still needs an agreed issuer and verification policy, adult-to-device binding, defined school permissions, expiry and recovery rules, independent review of the chosen library and its offline cost, and a conflict policy for divergent work. The [AdultGate interface](../game/src/app/shell/ports.ts) keeps that work separate. Treat an actual school’s arrangements for collecting, sharing and retaining pupil work as a deployment decision. No classroom pilot or legal approval is implied here.
