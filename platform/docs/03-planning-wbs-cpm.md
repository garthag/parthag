# Module 2: WBS, activities and CPM scheduling (Primavera P6-style)

## What it covers

| P6 concept | Here |
|---|---|
| WBS | `wbs_node`: a tree with dotted codes (`SHED-01.ERC.WH-1`), optionally linked to a hierarchy node |
| Activity ID | Generated as prefix + number in steps (A1000, A1010…), or typed |
| Activity types | Task dependent, start milestone, finish milestone |
| Durations | Original and remaining, in working days of the activity's calendar |
| Calendars | Global `6-DAY` (Mon–Sat), `5-DAY`, `7-DAY`, plus project calendars with holidays |
| Relationships | FS, SS, FF, SF with lag (negative = lead), lag counted on the predecessor's calendar |
| Constraints | Start on or after / before, finish on or after / before, mandatory start / finish |
| Data date and progress | Actual start / finish, remaining duration, retained logic |
| F9 | `POST /schedule` runs CPM and stores early and late dates, total and free float, and the critical flag |
| Must finish by | Late dates are computed back from the deadline, so float can be negative |
| Gantt | `GET /gantt` returns WBS bands and activities in early-start order |
| Fragnets | `POST /activities/fragnet` repeats a chain of steps for every node of a type |

## Data

```mermaid
erDiagram
    PROJECT ||--|| SCHEDULE_SETTINGS : has
    PROJECT ||--o{ WBS_NODE : "has (root = project code)"
    WBS_NODE |o--o{ WBS_NODE : "parent of"
    WBS_NODE }o--o| HIERARCHY_NODE : covers
    WBS_NODE ||--o{ ACTIVITY : contains
    ACTIVITY }o--|| WORK_CALENDAR : "works on"
    ACTIVITY }o--o| HIERARCHY_NODE : "located at"
    ACTIVITY ||--o{ ACTIVITY_RELATIONSHIP : "predecessor of"
    WORK_CALENDAR ||--o{ CALENDAR_HOLIDAY : has

    ACTIVITY {
        string code UK "A1000"
        enum type "TaskDependent, StartMilestone, FinishMilestone"
        int original_duration
        int remaining_duration
        date actual_start_finish
        enum constraint
        date early_start_finish "written by F9"
        date late_start_finish "written by F9"
        int total_float
        int free_float
        bool is_critical
    }
    ACTIVITY_RELATIONSHIP {
        uuid predecessor_id FK
        uuid successor_id FK
        enum type "FS SS FF SF"
        int lag "working days"
    }
    SCHEDULE_SETTINGS {
        date data_date
        uuid default_calendar_id
        date must_finish_by
        int critical_float_threshold
        string activity_prefix "A"
        int next_activity_number "1000"
    }
```

The physical hierarchy (Module 1) answers *where*, and the WBS answers *how the work is
organised and reported*. They are separate trees, as in P6. A WBS element can point at a
hierarchy node, and `wbs/generate` builds one tree from the other.

## How the scheduler works (`CpmScheduler`)
* It works in whole days. Internally a date is a *boundary* (the start of a day): an activity
  working Mon–Wed has start Mon and finish boundary Thu, and is shown as Mon → Wed.
* **Forward pass** in topological order. Start from the data date, then apply:
  * FS: start ≥ predecessor finish + lag;
  * SS: start ≥ predecessor start + lag;
  * FF: finish ≥ predecessor finish + lag;
  * SF: finish ≥ predecessor start + lag.

  Start constraints come next, and the result is snapped to the next working day.
  For an in-progress activity, the remaining duration runs from the data date or from its
  unfinished predecessors, whichever is later (retained logic). Completed activities keep their actual dates.
* **Backward pass** from the latest early finish, or from *must finish by* when set, using the mirror rules.
* **Total float** = working days between early and late finish. **Free float** = the slip
  possible before any successor's early date moves. An activity is critical when total float
  ≤ the threshold (default 0).
* Loops are found up front (Kahn's algorithm) and the activities involved are listed. Adding a
  link that would close a loop is refused when the link is created.
* The browser preview runs a JavaScript port of the same algorithm. It gives identical dates
  and floats on all 108 sample activities.

## Samples
* **SHED-01** (`POST /api/samples/steel-project`): engineering → procurement → fabrication (FAB.WH-1, FAB.PR-01)
  → erection (ERC.WH-1, ERC.PR-01). The WBS is generated from the steel structures under four phases.
  The data date is 1 Apr 2027 with design and procurement in progress. The forecast finish is 12 Jul 2027,
  driven by the foundations milestone (start on or after 1 Jun) and the erection sequence.
* **TWR-A** (`POST /api/samples/tower-project`): G+12 tower with two basements. The WBS mirrors Building › Floor.
  A five-step floor cycle (column rebar and shuttering → column concreting → slab shuttering
  → slab rebar SS+2 → slab concreting) repeats for all 16 levels, linked floor to floor with FS +3.
  Structure complete on 3 Dec 2027.

## Next (Module 3)
Baselines and variance, resources and cost loading, S-curves, and progress fed in from the Site DPR app.
