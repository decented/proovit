# Teacher-Custodied Student Profiles

**Date:** 2026-03-26
**Context:** How to onboard children and teachers onto Proovit without requiring each child to hold their own verified identity up front.

## The Problem

Teachers want to use Proovit in class immediately. Some parents will set up a verified-adult credential for themselves and their children when prompted, but many won't, at least not straight away. Children without their own identity still need to use the app and build up profile data (progress, scores, achievements).

Creating a credential on behalf of the child is not viable. It creates key-transfer problems and breaks the ceremony model a verified identity depends on (the user enters the details, a verifier confirms, guardian links cannot be edited after the fact, and so on).

## The Solution

**This is a Proovit feature, not a change to the identity system.** The credential scheme does not need to change at all.

### How it works

1. **The teacher has their own verified-adult credential.** This is the only credential needed to start.
2. **The teacher creates student entries within their own Proovit profile**, just like a mark book (for example "Year 4, Sam, seat 3"). No credential is needed for the student.
3. **Student progress is saved against the teacher's identity.** The data is held by the teacher's key and tagged with an internal student identifier.
4. **When a student gets their own credential**, the teacher does a handover: scans the child's QR code, Proovit migrates the profile data to the child's new identity, and the teacher's copy can be pruned.

### Why this works

- **No orphaned keys.** No throwaway keys are created for children who may never claim them.
- **The school device problem disappears.** Data is held under the teacher's identity, not on any specific device.
- **Class transitions work.** When a child moves to a new teacher, the old teacher can hand the data to the new teacher (teacher-to-teacher transfer, same mechanism).
- **GDPR is cleaner.** The school is the data controller (as it already is for student records), and the teacher's key is the technical mechanism.
- **It maps to existing practice.** Teachers already custody student data in mark books, Google Classroom, MyMaths and similar.

## Adoption Funnel

This design enables a zero-friction adoption path:

1. **Teacher tries Proovit.** Their credential is the only one needed.
2. **Kids enjoy it.** "Mum, we did this thing in maths today."
3. **Parents get curious**, or the teacher mentions it at parents' evening.
4. **A parent sets up a credential** and can now see their child's progress.
5. **The child gets their own credential.** The teacher verifies at parents' evening, and the profile data hands over.

Each step is optional. Nobody is blocked waiting for someone else to act. The teacher doesn't need parental permission to use a maths app in class, and the child doesn't need a credential to do maths.

## Design Questions (for later)

- **Handover UX:** What does the teacher-scans-child's-QR handover flow look like in the app?
- **Teacher-to-teacher transfer:** When a child changes class or year, how does the old teacher pass the profile to the new teacher?
- **Parent visibility:** Can a parent see their child's Proovit progress before the child has their own credential? (For example, the teacher shares a read-only view.)
- **Data format:** What does the student profile data look like as signed, encrypted records under the teacher's key?
