# Known groups on local devices and networks

20 December 2026 · Long-term proposal for the [connected worlds build](connected-worlds-build-strategy.md). The local build includes [single-browser group tools](teacher-custodied-profiles.md), a voluntary co-op and a [paper greenhouse project](../game/docs/community-greenhouse.pdf). This plan adds no network service to the current release.

**Share a project first. Keep each learner's maths history on their own device.** A school can buy installation, updates and support from a named supplier while running the service on its own equipment. A home-education group can appoint an organiser to run the same software. Keep both choices independent of a future hosted product.

## What a child experiences

At a weekly home-education meeting, a familiar adult opens the group's greenhouse project. The children at the seed table choose beans. The workshop team offers a watering robot. The builders see the donated machine watering the beans in their shared greenhouse. Back home, each child can carry on with their own farm or workshop. Nobody needs to keep the server running between meetings.

Use familiar, adult-approved team names and symbols such as Oak and Robin. Show “The Oak team shared a watering robot” once when it arrives. Leave the machine visible afterwards. Let the group identify individual contributions in person. No stranger matching, public directory, direct messages, free text, uploads, trade requests or popularity scores. A child who opts out can finish the same project privately.

## Order of delivery

| Stage | What to build | Decision to move on |
| --- | --- | --- |
| Now · One computer | Keep local profiles, explicit turn changes and separate learning records. Build the voluntary co-op on one device first. | Two siblings can alternate offline, share a seed or design once and keep different maths histories. No server or account required. |
| Next · One room | At the classroom milestone, offer a printable project card with stock item symbols. The adult records contributions on one shared display. | Run the entire greenhouse project across disconnected devices, including a late arrival, a child declining and a device leaving early. Keep this fallback permanently. |
| First network prototype | Run the same project between two browsers and a local hub with synthetic groups. Start with copied blueprints and stock seed varieties. Leave finite donations on one device until claims survive disconnection and retry. | Demonstrate two isolated groups, no internet connection, no leaked learner records, restart recovery and no repeated arrival notice. Run the hardware trials below. |
| School and co-op packages | Package the same tested release for an existing school server or a portable host. Include setup, update, recovery, end-of-term deletion and handover instructions. | A fresh installation, restore and removal work from the written instructions. Prepare the deployment review below before using pupil data. |
| Optional later decisions | Consider roaming profiles only if changing devices is a real obstacle. Consider remote groups or managed hosting separately if local participation proves insufficient. | Document the new data flows, permissions, operational owner and legal review for each option. Local play and the local hub must still work without them. |

The network prototype can follow the classroom exercise alongside Railway Island. It does not delay Robot Factory, sibling play or subsequent game releases. No school recruitment or spare Raspberry Pi is required to build and simulate it.

## Where data lives

| Place | Keep here | Exclude from the shared project |
| --- | --- | --- |
| Keeper's browser | Profile, skill estimates, attempts, hints, accessibility choices, worlds, wallet and private inventory | All personal learning and save data |
| Adult's register | Membership decisions and any link between a team and actual people, under the organiser's control | Real names, contact details and attendance lists |
| Local hub | Group-scoped team identifiers, approved symbols, project state, item type, quantity, transaction ID and receipt state. Keep only the operational records needed for support and recovery. | Individual maths levels, learner IDs, free-form content, behavioural analytics and public profiles |
| Support provider | Software version, documented device requirements and diagnostic summaries reviewed by the operator before sending | Routine access to the hub, pupil data, backups or a permanent remote connection |

A project joins devices. It does not recognise a child on another computer. Keep a regular device per child where possible. The existing adult-mediated backup makes a separate copy. Do not merge histories by alias, network address or team. A later roaming design needs its own identity, conflict, recovery and deletion rules.

## The first hub

- **Run it locally.** Start with one small service and a transactional database such as SQLite on local storage. Serve the game assets and project API from the same stable, school-approved HTTPS address. Plan local name resolution, browser trust and device permissions with IT. Keep the [existing launcher](../game/scripts/offline-launcher.mjs) bound to loopback. A new browser address has separate local saves, so plan a deliberate handover before changing addresses.
- **Keep the boundary visible.** In the local-only package, bundle assets and guides, disable external AI and external requests, keep project responses out of the static offline cache and install updates through the operator. Test with the internet disconnected and inspect outbound requests, including logs and integrations. Document any school-managed DNS, proxies and backups. Avoid a blanket claim that data never leaves until the installed configuration is checked.
- **Admit known participants.** The adult starts a session, assigns teams and approves each joining device in person. A short-lived invitation identifies a session. The adult confirms the device before access. Enforce group and role on every operation. Access to Wi-Fi alone grants nothing. Offer pause, remove, close and clear controls. Expire access at session end and clear shared views on handover. The current local PIN and selectable aliases do not prove identity.
- **Handle interruptions.** Keep private play independent. If the hub disappears, mark the shared view unavailable. On reconnection refresh the project and check the last operation ID before retrying. Never promise a completed donation while offline. For limited stock, reserve before transfer, reconcile after interruption and release only after confirmed cancellation. A repeated request must yield the original receipt. Start with copies to avoid losing anyone's supplies.
- **Close cleanly.** Default to a session-only project. Let an adult explicitly retain a project for a defined series of meetings with an end date. Remove expired membership, project data and cached views. Document backup expiry and test that restoring a backup cannot reopen a closed group. Keep private progress intact.
- **Evaluate MySignet and Keep later.** Compare them with the simplest local approach for adult administration, recovery and portability. Verify offline operation, what leaves the network, dependencies, maintenance and school acceptance before selecting either. No child identity service is required for the first shared project.

## Finding the smallest practical server

Prefer existing supported school equipment where available. For a portable group, compare a spare Raspberry Pi, a refurbished mini PC and a small virtual machine. Rendering stays on the pupils' devices. Test asset delivery separately from the much smaller shared events. The existing packaged site measured about 28 MiB on the development machine on 20 December. That is a disk footprint, not a memory requirement or a network benchmark.

**Trial sizes, not minimum specifications.** Start with a VM limited to one CPU and 512 MiB RAM. Repeat with two CPUs and 1 GiB, then 2 GiB. Compare with available Pi hardware, starting with a Pi 3-class board and a Pi 4-class board where supported. Record OS, CPU architecture, storage, power supply, network, usable disk and software versions. A simulated limit on a desktop cannot establish a Pi's capacity.

1. Automate 2, 8, 16 and 32 simultaneous clients. Try a cold whole-class launch, a warm start, a burst of contributions and a 45-minute session. Repeat with two groups on the same host. Run three times per configuration.
2. Measure time until playable, 95th-percentile receipt time, CPU, peak memory, disk growth, network traffic and failed requests. Compare a wired host and shared Wi-Fi. Measure first installation separately from repeat visits.
3. Interrupt the network, restart the process during a claim, fill a disposable test volume and restore a backup. Require zero lost confirmed gifts, duplicate claims or cross-group disclosures. Verify local play remains available after installation.
4. Provisional targets for 32 clients are a warm start within five seconds and 95% of receipts within one second with at least 25% memory headroom. Record cold-start results and pre-install assets if needed. Publish the smallest configuration passing all three runs for each group size, plus a recommended configuration with spare capacity. Label simulation and physical results separately. No minimum is verified yet.

**Make the Pi a learning project.** Give children a separate practice kit with fictional teams and dummy seeds. Let them measure how long eight and then 32 deliveries take, graph the results and try restoring a pretend greenhouse. Keep real registers, credentials, production backups and administration with adults.

## Who takes responsibility

| Route | Accountable operator and evidence to prepare |
| --- | --- |
| Volunteer-run home-education group | Named organiser and deputy, agreed membership and safeguarding contact, plain family information, equipment custody, updates, retention and a plan if the organiser leaves. Keep the paper option. |
| School-managed server | School or trust names the service owner, IT administrator and safeguarding contact. Supply a data-flow diagram, installation inventory, access roles, retention schedule, recovery drill and incident process. |
| Supported on-site service | Identify the contracting organisation, support hours, patch commitments, incident escalation, liability terms, applicable insurance evidence, subcontractors and exit plan. Specify exactly who can see what during support. A school can procure central support without central pupil storage. |

These are procurement options. No insurance cover, supplier appointment or school approval is claimed. Check requirements with the individual school or trust. Compare equipment, support time, replacements and maintenance alongside purchase price.

## UK deployment review

Local operation reduces the data exchanged. It does not establish a legal exemption. Keep the following review separate from engineering with synthetic data.

- Treat linkable aliases, group activity and device logs as potentially personal. Keep mappings separate, minimise logs and avoid promising anonymity in small groups. See the [ICO guidance on anonymisation and pseudonymisation](https://ico.org.uk/media2/aahlfdke/anonymisation-all-1-0-21.pdf).
- For a school in England, involve its data protection officer early. Document purposes, lawful basis, controller and processor roles, transparency, access, retention, deletion, supplier terms and safeguarding. Assess the adaptive learning profiles as well as the hub. Complete a data protection impact assessment where processing is likely to be high risk. See [DfE guidance on procuring educational technology](https://www.gov.uk/guidance/data-protection-in-schools/procuring-educational-technology-edtech). A home-education group must assess its own arrangements.
- Assess the actual service and provider under the [Ofcom Online Safety Act checker](https://www.ofcom.org.uk/os-toolkit/regulation-checker/regulation-checker). Distinguish device-only play, a genuinely isolated local service, the public website and any internet-enabled exchange. Check what one user can make visible to another, including designs. Revisit scope before adding remote access or links between groups. Closed membership alone does not settle the question.
