# Grade 200-plus Himalayan treks on one scale

The research notes document more than 200 named Himalayan treks, and each one gets a provisional level here. They do sort cleanly onto one five-level scale. Each trek takes the highest level it reaches on any of three things you can measure: the highest point, the hardest single day, and the hardest terrain (on the SAC/OSM `sac_scale`). After that, one level can be added for long, remote or camping-dependent routes. Checked against Indiahikes and Bikat grades, the scale usually lands between the two: Indiahikes tends to grade one step harder and Bikat one step softer. It breaks most clearly on Ladakh's 4,800-5,000 m passes, which local operators call "Easy" or "Easy-Moderate". Level 1 is the walks under 3,000 m in Kangra and Kullu (Triund, Kareri, Kheerganga). Level 5 covers the glacier and rope passes (Kalindi Khal, Tashi Lapcha, Gondogoro La, Dhaulagiri Circuit, Pin Parvati) and Bhutan's Snowman. The most popular teahouse treks, including EBC and the Annapurna and Manaslu circuits, sit at Level 4. December 2026 is a bad moment for a static list. Most of the Kashmir circuit treks have been closed since April 2025. Gangotri stopped issuing permits above 4,000 m after the Kedartal disaster. Kangra bans winter trekking above 2,500 m from 20 December. Chadar did not run in 2026, and the Goecha La pass itself is closed. So the app needs a status field, not only a grade. Many altitudes and day counts in the notes were never checked against a source. They are marked † throughout and should not ship as fact.

## A five-level scale built on three measurable axes

Operators all grade from the same few inputs: hours walked per day, highest altitude, daily ascent, snow and passes, remoteness and the experience needed. None of them publishes a formula, and their altitude cut-offs differ. Still, the published bands share natural breaks at about 3,000-3,500 m, 4,500 m and 5,000-5,500 m. Indiahikes puts **Moderate above 4,270 m, Moderate-Difficult above 4,500 m and Difficult above 5,000 m** ([Indiahikes](https://www.indiahikes.com/blog/difficulty-ratings-mean)). KE Adventure's Challenging grade sleeps "generally up to 5000m", and its Tough grade spends time above 5,000 m ([KE Adventure](https://keadventure.com/about/our-holidays/grades-explained)). Medical guidance adds the rule that matters most for acclimatisation: above 3,000 m, **sleep no more than 500 m higher per night, with an extra night for every 1,000 m gained** ([CDC Yellow Book](https://www.cdc.gov/yellow-book/hcp/environmental-hazards-risks/high-altitude-travel-and-altitude-illness.html)).

For the effort axis, the proposal uses the Swiss rule: **effort-km = distance km + ascent m/100 + descent m/200**, and walking hours ≈ effort-km × 0.25 ([swisstopo](https://www.swisstopo.admin.ch/en/time-management)). For the terrain axis it uses the SAC T1-T6 scale that OSM stores as `sac_scale`. On that scale, T4 covers talus, easy snowfields and snow-free glacier crossings, and T5 adds snowfields where you can slide and the need for crampons and ice axe ([OSM wiki](https://wiki.openstreetmap.org/wiki/Key:sac_scale)).

| Level | Label | Highest point | Hardest day (walking hours) | Terrain (SAC) | Other conditions |
|---|---|---|---|---|---|
| 1 | Easy | under 3,000 m | ≤ 4 h (effort-km ≤ 16) | T1-T2, no snow | ≤ 4 days; road within a day |
| 2 | Easy-Moderate | 3,000-3,999 m | ≤ 6 h (≤ 24) | ≤ T2 | |
| 3 | Moderate | 4,000-4,799 m | ≤ 9 h (≤ 36) | ≤ T3, easy seasonal snow, moraine on a made trail | ≤ 4 nights sleeping at 4,000 m or higher |
| 4 | Hard | 4,800-5,599 m | ≤ 12 h (≤ 48) | T4: trackless moraine or boulders, glacier crossings without crevasses, steep snow on a pass, river fords, ladders | ≤ 2 nights sleeping at 5,000 m or higher |
| 5 | Very hard / semi-technical | 5,600 m or higher | over 12 h | T5+: crevassed glacier, fixed ropes, crampons and ice axe required | > 2 nights at 5,000 m or higher; multi-day exploratory route |

How the rules work:

1. **Take the highest axis.** The level is the highest one any single axis reaches. Operators already work this way informally: snow, or a pass above 5,000 m, raises a grade by itself.
2. **Add one level, once, for long and remote routes.** Add it when two or more of these hold: six or more nights sleeping at 4,000 m or higher; total ascent over 6,000 m; four or more days on foot from a road; three or more nights that depend on camping.
3. **Set a minimum of Level 4 for special hazards.** Some dangers sit outside all three axes, such as walking on a frozen river (Chadar).
4. **Show the itinerary check as a warning, not a grade input.** It is the CDC 500 m rule, and it describes how fast an itinerary climbs, not the route itself.

### Three changes to the first draft, made after checking against operator grades

All three loosen the draft in grading_systems.md, because the tighter version gave the wrong answer on well-known treks.

- **The top altitude band moves from 5,400 m to 5,600 m.** Under the old cut-off, Thorong La (5,416 m), Kala Patthar (5,545 m) and Chhukung Ri (5,550 m) would have put the Annapurna Circuit and EBC in the same level as roped glacier passes. Bikat grades both at **level 5, below the 6 it gives Pin Parvati, Kalindi Khal and Auden's Col** ([Bikat](https://www.bikatadventures.com/Home/Blog/Bikat-Rating-Scale)).
- **The hardest-day hours are wider than the draft's 4 / 5.5 / 6.5 / 8 h.** Operators' hour bands describe a typical day, but pass and summit days run longer even on treks they call Moderate. Indiahikes rates Sandakphu "Moderate" even though it has **7-9 hour days** ([Indiahikes](https://indiahikes.com/trek/sandakphu-phalut)).
- **The remoteness add-on needs two triggers, not one.** With one trigger, almost every Nepali camping trek became Level 5.

The scale borrows Indiahikes' best-known words for Levels 1-3. It uses "Hard" and "Very hard" for Levels 4-5 because Indiahikes' single "Difficult" covers both EBC and roped glacier passes. On the Indian treks graded by both Indiahikes and Bikat, the scale's level matches at least one of them, or sits between them, in almost every case.

## The master list, easiest to hardest

**How to read these tables.**
- **Levels are provisional.** I assigned them by hand from each trek's highest point and the terrain drivers in the notes. The notes give almost no per-day hours or ascent figures, so the effort axis and the remoteness add-on could only be applied where a source gives hours. "4↑" marks a Level 4 route that probably gets the remoteness add-on (and becomes Level 5) once its nights and ascent are counted.
- **† marks a figure, or a whole row, that the notes flagged as unverified** (marked †, [unverified] or UNVERIFIED there). These are background values, not checked against a source. They are kept so the list is complete, but they need checking before the app shows them.
- Heights are in metres, converted from Indiahikes' feet where needed. Days are trekking days unless marked "pkg" (a full package counted from Delhi or Dehradun).
- Grade abbreviations are listed in the source key at the end. Within each level, rows run roughly from lowest to highest.

### Level 1 — Easy (under 3,000 m, short)

| Trek | Where | High point (m) | Days | Operator grades | Notes and status |
|---|---|---|---|---|---|
| Bijli Mahadev | Himachal, Kullu | 2,460 | ½ (IH 3-day version) | TT Easy; IH Easy | |
| Malana | Himachal, Kullu | ~2,650 | 1-2 | TT Moderate | The scale reads one step softer than TT |
| Prashar Lake | Himachal, Mandi | 2,730 | 1-2 | TT Easy | |
| Dainkund | Himachal, Chamba | 2,755 | ½ | TT Easy | |
| Triund | Himachal, Kangra | 2,850 | 2 | TT Easy | From 20 Dec 2026, winter trekking only with prior approval from the Kangra police chief (SP) |
| Kareri Lake | Himachal, Kangra | 2,930 | 3 | TTH Easy; TT Moderate; IH page text "moderate-level" | Same Kangra winter exception, SP approval needed |
| Kheerganga | Himachal, Kullu | 2,960 | 1-2 | TT Easy | Camping prohibited |
| Deoriatal (lake only)† | Uttarakhand, Rudraprayag | ~2,440† | 1-2† | — | |
| Lidderwat† | J&K, Anantnag | ~3,000† | 1-2† | — | Aru area; 2026 status not confirmed |
| Varsey (Barsey) Rhododendron† | Sikkim, West | ~3,000† | 2-3† | — | No source found at all |

### Level 2 — Easy-Moderate (3,000-3,999 m)

| Trek | Where | High point (m) | Days | Operator grades | Notes and status |
|---|---|---|---|---|---|
| Nag Tibba | Uttarakhand | 3,022 | 2 | IH Moderate; BRS 1 | **Operators are two steps apart**; the scale lands between them |
| Dodital (lake)† | Uttarakhand | ~3,024† | 5-6† | BRS 3 | The Darwa Top variant is Level 3 |
| Tamang Heritage Trail | Nepal, Langtang | 3,165 (Nagthali) | 8 | NHT Easy to Moderate | |
| Poon Hill / Ghorepani† | Nepal, Annapurna | ~3,210† | 4-5† | — | |
| Mohare Danda† | Nepal, Myagdi | ~3,300† | 5-7† | — | |
| Panwali Kantha† | Uttarakhand | ~3,300† | 4-6† | BRS 3 | |
| Arun Valley / Salpa Pass† | East Nepal | ~3,350-3,460† | 12-16† | — | Long; some camping† |
| Madhyamaheshwar (+ Budha)† | Uttarakhand | ~3,497-3,900† | 4-5† | — | |
| Georgia Atsunta Pass | Uttarakhand | 3,530 | 7 | IH Moderate-Difficult | IH grades it two steps above the altitude; the reason is not in the notes |
| Har Ki Dun | Uttarakhand | 3,536 | 7 | IH Moderate; BRS 4 | Govind Pashu Vihar park permit |
| Ruinsara Tal† | Uttarakhand | ~3,600† | 6-7† | — | |
| Kalpeshwar–Rudranath† | Uttarakhand | ~3,600† | 4-6† | — | |
| Gangabal / Naranag | J&K, Ganderbal | ~3,600 | 3-4 | TV Moderate | Steep first day. **Reopened 31 Aug 2026**; registered operator only |
| Ratti Gali Lake | Pakistan Himalaya, Neelum (AJK) | 3,600-3,683 | 1 (3 via Jalkhad) | IG Easy to Moderate | UK advises against all but essential travel to AJK |
| Helambu† | Nepal | ~3,600-3,650† | 5-7† | — | |
| Dayara Bugyal | Uttarakhand | 3,606 | 4-6 | IH Easy-Moderate; BRS 1 | Meadow camping allowed again since 20 Jul 2026 |
| Shey Phoksundo (short)† | Nepal, Dolpa | ~3,611† | 7-9† | — | |
| Sandakpur (Ilam)† | East Nepal | 3,636† | 3-5† | — | |
| Khopra Danda | Nepal, Annapurna | 3,660 (4,500 with Khayer Lake) | 7-8+ | LWH Moderate; BRS 4 | Level 3 with the Khayer Lake side trip |
| Chandrakhani Pass | Himachal, Kullu | 3,660 | 3-5 | TTH Easy-Moderate; IH Moderate; TT Moderate | |
| Pindari Glacier (Zero Point)† | Uttarakhand, Bageshwar | ~3,660† | 6 | — | Moraine at Zero Point† |
| Deoriatal–Chandrashila | Uttarakhand | 3,683 (IH); ~4,000† elsewhere | 3-6 | IH Moderate | Altitudes disagree |
| Rara Lake† | Nepal, Mugu | ~3,700† | 7-10† | — | |
| Tsum Valley† | Nepal, Gorkha | ~3,700† | 12-16† | — | Restricted area: guide and agency required |
| Brahmatal | Uttarakhand | 3,734 | 6 | IH Easy-Moderate; BRS 3 | |
| Phulara Ridge | Uttarakhand | 3,763 | 6 | IH Moderate; BRS 2 | |
| Pathibhara Temple | East Nepal | 3,794 | 4-6† | AH Easy | |
| Sham Valley | Ladakh | 3,800 | 3-4 | G2L Easy | |
| Jomsom–Muktinath | Nepal, Mustang | 3,800 | 9-10+ | LWH Easy | Mostly road now |
| Bumthang Owl Trek | Bhutan | ~3,800† | 3 | kimkim Easy | Bhutan SDF and guide rules |
| Dev Kyara† | Uttarakhand | ~3,800† | 10 | BRS 3 | |
| Kedarkantha | Uttarakhand | 3,810 | 5-6 | IH Easy-Moderate; BRS 2 | Winter summit day climbs more than 1,000 m in snow; the effort axis may lift it to Level 3 |
| Aancha Top | Uttarakhand | 3,810 | 6 | IH Easy-Moderate | |
| Kuari Pass | Uttarakhand | 3,815 | 6 | IH Moderate; BRS 3 | |
| Ali–Bedni Bugyal | Uttarakhand | 3,825 | 6 | IH Easy-Moderate; BRS 3 | Meadow camping allowed again |
| Kalinchowk† | East Nepal | 3,842† | 2-3† | — | |
| Ruby Valley (Pangsang La) | Nepal, Ganesh Himal | 3,842 | 7-12 | NAT Easy (7-day) / Moderate (circuit) | |
| Singba Rhododendron | North Sikkim | 3,850 | 9 | — | |
| Api Base Camp only† | Far-west Nepal | ~3,860† | 14-16† | — | Long and remote |
| Milam Glacier† | Uttarakhand, Pithoragarh | ~3,870† | 8-10† | — | Landslide-prone gorge; Inner Line Permit plus ITBP clearance |
| Everest View / Panorama† | Khumbu | ~3,870† | 5-8† | — | |
| Kafni Glacier† | Uttarakhand | ~3,860† | 5-7† | — | |
| Makra Peak† | Pakistan Himalaya, Kaghan | ~3,885† | 1-2† | — | |
| Beas Kund | Himachal, Kullu | 3,893 (IH) / 3,700 (TT) | 2-4 | TTH Easy-Moderate; IH Moderate; TT Moderate; BRS 2 | |
| Ranthan Kharak | Uttarakhand | 3,928 | 7 | IH Moderate | |
| Surya Top | Uttarakhand | 3,932 | 7 | IH Moderate | |
| Adi Kailash / Om Parvat | Uttarakhand, Pithoragarh | 3,987 | 9 (pkg) | TMI moderate | Inner Line Permit; foreigners restricted |
| Shalu–Nartang and Lhasa day walks | Tibet | not stated (above 3,600 m) | 1-4 | TTO "moderately long", "relatively simple" | Level provisional until altitude is known; Tibet permits |

### Level 3 — Moderate (4,000-4,799 m)

| Trek | Where | High point (m) | Days | Operator grades | Notes and status |
|---|---|---|---|---|---|
| Fairy Meadows – Nanga Parbat (Raikot) BC | Pakistan Himalaya | ~4,000 | 2-3 | A&B Moderate; IG Moderate; BBP Medium; Dawn Beginner | UK advises against all travel on the KKH between Mansehra and Chilas |
| Chitta Katha Lake | Pakistan Himalaya, Neelum (AJK) | ~4,000 | 2-3 | BBP Medium-Hard | Unmarked trail; foreigners "may not get permission"; AJK advisory |
| Nanda Devi East BC | Uttarakhand, Pithoragarh | 4,000 | 17 (pkg) | TMI moderate | Inner Line Permit plus ITBP clearance; remote |
| Panch Kedar circuit† | Uttarakhand | ~4,000† | 12 | — | |
| Tarsar Marsar | J&K, Anantnag | ~4,024 | 6 | IH Moderate; TV Moderate; BRS 4 | **Closed** since Apr 2025; IH called off 2026 |
| Kolahoi Glacier | J&K, Anantnag | ~4,000+† | 3-4 | TV Moderate | **Closed** |
| Miyar Valley | Himachal, Lahaul | 4,024 | 7 | IH Moderate; BRS 4 | |
| Pikey Peak | Nepal, Solu | 4,065 | 7-10 | — | |
| Manimahesh lake† | Himachal, Chamba | ~4,080† | 2-3† | — | Pilgrimage season† |
| Annapurna Base Camp | Nepal, Annapurna | 4,090 | 8-10+ | LWH Moderate; BRS 4 | National-park guide rule, loosely enforced |
| Kailash Kund | J&K, Doda | ~4,100 (from a blog title only) | 2-3† | — | Weak source |
| Saipal BC only† | Far-west Nepal | ~4,100† | — | — | |
| Merak–Sakteng | Bhutan, east | ~4,100-4,200† | 3-4 | LP Medium | |
| Dodital–Darwa Top† | Uttarakhand | ~4,150† | 5-6† | IH DIY "difficult" | |
| KGL (Kashmir Great Lakes) | J&K, Ganderbal | 4,180 (IH) / ~4,200 (TV) | 6-8 | IH Moderate-Difficult; TV Moderate to Difficult; BRS 4 | **Closed** (Tourism) or "Restricted" (Ganderbal); IH called off 2026 |
| Druk Path | Bhutan | ~4,200 | 4-6 | kimkim Easy; LP Medium | |
| Dzongri | West Sikkim | 4,200 | 7 | TMI Moderate | Sikkim trekking permits |
| Saiful Muluk – Ansoo Lake† | Pakistan Himalaya, Kaghan | ~4,200† | 1-2† | — | Snowfields into July† |
| Deosai traverse on foot† | Pakistan Himalaya | ~4,100-4,200† | 3-5† | IG Easy to Moderate (the crossing) | |
| Sar Pass | Himachal, Kullu | 4,220 | 4-5 | TTH Moderate; TT Moderate; BRS 3 | |
| Upper Mustang | Nepal, Mustang | 4,230 (Lo Manthang ~3,840†) | 10-16 | LWH Moderate | Restricted; US$50/day fee (start date not confirmed) |
| Panchachuli BC† | Uttarakhand | ~4,260† | 6-8† | — | Inner Line Permit |
| Bhrigu Lake | Himachal, Kullu | 4,270 (IH) / 4,300 (TT) | 3-4 | TTH Easy-Moderate; IH Moderate; TT Moderate; BRS 2 | |
| Amarnath Yatra route | J&K | ~3,880 cave; Mahagunas ~4,270† | 1-5† | not graded | Pilgrimage, ran 3 Jul – 28 Aug 2026 |
| Hampta Pass | Himachal, Kullu→Lahaul | 4,287 (IH) / 4,270 (TT) | 5-6 | TTH, IH and TT all Moderate; BRS 4 | ₹50 check post |
| Langtang Valley | Nepal, Langtang | 4,300 (Kyanjin Ri 4,773† optional) | 7-10 | LWH Easy-Moderate | |
| Valley of Flowers + Hemkund | Uttarakhand | 4,300 | 6 | IH Moderate | Hemkund day is about +1,100 m†; day entry only in the national park |
| Chandratal | Himachal, Spiti | 4,300 | 2-4 | TT Moderate | |
| Indrahar Pass | Himachal, Kangra→Chamba | 4,316 (IH) / 4,342 (TT) | 4-5 | TT Difficult; IH "fairly tough" in monsoon | Boulder scramble† could lift it to Level 4. **Effectively closed by the Kangra winter ban** |
| Timbung Pokhari | East Nepal | 4,335 | 7-9† | AH Easy | The scale is two steps harder than AH |
| Deo Tibba BC | Himachal, Kullu | 4,480 | 5-6 | TT Difficult; BRS 4 | |
| Snow Leopard trek (Rumbak) | Ladakh | 4,500 | 10-12 | G2L Moderate | Jan–Feb cold |
| Mardi Himal | Nepal, Annapurna | 4,500 | 4-7 | LWH Moderate | |
| Dagala Thousand Lakes | Bhutan | ~4,500† | 5-6 | kimkim Easy; LP Medium | |
| Spiti Left Bank† | Himachal, Spiti | ~4,500† | 5-6† | — | |
| Kanari Khal | Uttarakhand | 4,515 | 12 (pkg) | TMI tough | |
| Tsho Rolpa | East Nepal, Rolwaling | 4,540 (4,700 with Dudhkunda) | 7 | AH Moderate | |
| Dudh Kunda (Solu) | East Nepal | 4,560-4,600 | 8-12 | AA "Mid strenuous" | Camping at the lake (no lodges) |
| Satopanth Tal† | Uttarakhand, Mana | ~4,600† | 6 | BRS 4 | Moraine trail, cold camps |
| Gosainkunda (with Langtang) | Nepal | 4,610 | 10-14 | LWH Moderate | |
| Gosainkunda–Helambu via Laurebina La† | Nepal | ~4,610† | 7-10† | — | |
| Milke Danda / Jaljale† | East Nepal | ~4,000-4,700† | 8-12† | — | |
| Namtso kora† | Tibet | ~4,718† | 3-7 | — | Tibet permits |
| Kanchenjunga South BC† | East Nepal | ~4,730† | 12-15† | — | Restricted area; very basic teahouses† |
| Chenap Valley | Uttarakhand | 4,750 | 9 (pkg) | TMI tough | |
| Jomolhari short / Loop | Bhutan, Paro | Jangothang ~4,080†; passes to ~4,900† | 6 | kimkim Easy; LP Medium | Level 3 or 4 depending on the unverified pass height |

### Level 4 — Hard (4,800-5,599 m, T4 terrain, or a 9-12 h hardest day)

| Trek | Where | High point (m) | Days | Operator grades | Notes and status |
|---|---|---|---|---|---|
| Vasuki Tal† | Uttarakhand | ~4,150-4,300† | 8 | BRS 5 | Moraine, exposed traverse† (terrain sets the level) |
| Sunderdhunga† | Uttarakhand | ~4,300† | 7-9† | IH DIY "difficult" | Rough moraine† |
| Gaumukh–Tapovan | Uttarakhand, Gangotri | 4,329 (IH) / 4,880 (TMI) | 8 | IH Moderate-Difficult; TMI tough | Boulder moraine across the glacier snout. **Gangotri permits above 4,000 m suspended** |
| Warwan Valley | J&K / Kargil | 4,418 | 7 | IH Difficult; BRS 5 | Knee-deep icy streams, two waded crossings. IH "may not run" in 2026; Kishtwar side closed |
| Bagini Glacier† | Uttarakhand | ~4,500† | 6-8† | — | Moraine†; village-occupancy rule |
| Buran Ghati | Himachal, Shimla→Kinnaur | 4,572 (IH) / 4,590 (TT) | 7-8 | IH and TTH Moderate-Difficult; TT Difficult; BRS 4 | Steep snow descent, rappel early in the season† |
| Pangarchulla Peak | Uttarakhand | 4,593 | 7 | IH Difficult; BRS 5 | Boulder and snow summit. A ~13 h summit day† would make it Level 5 |
| Rupin Pass | Uttarakhand→Himachal | 4,657 | 6-8 | IH Moderate-Difficult; BRS 4 | Snow gully below the pass† |
| Dharansi Pass† | Uttarakhand | ~4,200-4,700† | 7-9† | — | Exposure†; next to the closed Nanda Devi core |
| Bharadsar Lake† | Uttarakhand | ~4,700† | 9 | BRS 5; IH DIY "difficult" | Steep snowfields† |
| Bara Bhangal (Kalihani Pass)† | Himachal | ~4,700† | 9-11† | BRS 5 | Long and remote |
| Goechala (to Viewpoint 1) | West Sikkim | ~4,600 (pass 4,940, **closed**) | 8-10 | IH Difficult; BRS 5; TMI Moderate | 12-14 h summit day starting near midnight puts it **on the Level 4/5 line** |
| Ripchar Valley | Ladakh | 4,800 | 4-5 | G2L Easy-Moderate | **Two steps above the operator** (see disagreements) |
| Roopkund | Uttarakhand | ~5,029† (Junargali ~4,800†) | 8 | IH formerly Moderate-Difficult† | Steep snow and ice†; camping at Bedni allowed again |
| Thamsar Pass† | Himachal, Kangra | ~4,800† | 6-8† | — | Kangra winter ban |
| Kinner Kailash shivling† | Himachal, Kinnaur | ~4,800† | 2-3 | — | |
| Nandi Kund | Uttarakhand | 4,805 | 13 (pkg) | TMI tough | |
| Spituk–Stok via Stok La† | Ladakh | ~4,850† | 6 | TMI Easy | **Three steps above the operator**, if the height is right |
| Jomolhari main (via Lingshi)† | Bhutan | ~4,850-4,900† | 7 | LP Medium-hard; kimkim Easy | |
| Kedartal | Uttarakhand, Gangotri | 4,877 | 7 | IH Difficult; BRS 4 | Exposed scree†, rockfall. **No permits**; 8 people missing after the 27 Oct 2026 avalanche |
| Numbur Cheese Circuit | East Nepal | 4,880 (Gyajo La) | 11-15 | Breeze Moderate | Some nights in tents; the scale is two steps harder than Breeze |
| Chandratal–Baralacha La† | Himachal, Lahaul | ~4,890† | 4-5† | — | |
| Lamayuru–Alchi | Ladakh | 4,900 | 4-5 | G2L Easy-Moderate | Two steps above the operator |
| Lamayuru–Chilling | Ladakh | 4,900 | 6-7 | G2L Moderate | |
| Rumtse–Tso Moriri | Ladakh | 4,900 | 7-8† | TMI Moderate | Inner Line Permit† |
| Pin Bhaba Pass | Himachal, Kinnaur→Spiti | 4,915 | 7-9 | IH Difficult; TTH Moderate-Difficult; TT Difficult | Steep snow descents† |
| Green Lake | North Sikkim | 4,935 | 16 | TMI Tough | Zemu glacier approach |
| Bali Pass | Uttarakhand | 4,940 (IH) / 4,800 (TMI) | 8 | IH Difficult; TMI tough; BRS 5 | Steep snow gully, rope often fixed† (Level 5 if a rope is needed) |
| Bailey Trail (Tse La) | Arunachal | ~4,980 | 10 (69 km) | Trekup Moderate to difficult | Army-regulated area; Inner Line Permit plus Protected Area Permit |
| Laya–Gasa | Bhutan | Sinche La ~5,000†; scramble to ~4,880 | 10-12 | LP Medium-hard; kimkim Moderate to challenging | |
| Khatling–Sahasratal / Masar Tal | Uttarakhand | 5,000 | 16 (pkg) | TMI tough | Moraine |
| Kugti Pass† | Himachal | ~5,040† | 6-7† | — | |
| Shingo La (Padum–Darcha) | Zanskar→Lahaul | 5,090 (TMI's 4,060 is likely an error) | 8-10 | G2L Challenging; TMI Difficult | |
| Manaslu Circuit | Nepal, Gorkha | 5,106 (NHT) / 5,213 (LWH) | 14 (10-18) | LWH Moderate | Restricted area; guide and agency. **The scale is two steps harder than LWH** |
| Mesokanto La† | Nepal, Manang | ~5,100+† | — | — | |
| Ganja La | Nepal, Langtang→Helambu | 5,122 / 5,132 | 11-14 | LWH Challenging / Difficult | 3+ nights camping, ladder, microspikes Oct–Apr |
| Tingri → Everest BC (north) | Tibet | 5,150 (5,300 high point) | 4 (70 km) | TTO "all fitness levels" and also "demanding" | Tibet permits |
| Ganden–Samye | Tibet | 5,250 | 4-5 (80 km) | WH Moderate to difficult; TTO "leisure trek" | **Sources sharply disagree** |
| Markha Valley | Ladakh | 5,200 (Kongmaru La) | 7-8 | G2L Moderate; BRS 5 (winter 4) | |
| Kanchenjunga BC (Sikkim listing) | Sikkim | 5,200 | 11 | TMI Moderate | Route not described |
| Kinner Kailash Parikrama† | Himachal | ~5,240† | 6-8† | — | |
| Chandrabhaga Glaciers | Himachal, Lahaul | 5,243 | 7 | IH Moderate-Difficult | |
| Mayali Pass | Uttarakhand | 5,300 | 12 (pkg) | TMI tough | Glacier pass (Level 5 if crevassed) |
| Nar Phu | Nepal, Manang | 5,322 | 9 | LWH Moderate to Challenging | Restricted area |
| Gama / Kharta Valley | Tibet, Everest east | 5,344 | 7-8 (~111 km) | WH Difficult; TTO Strenuous | |
| Lamayuru–Darcha | Ladakh→Lahaul | 5,350 | 10-12 | G2L Challenging | |
| Gokyo Lakes & Gokyo Ri† | Khumbu | ~5,357† | 11-13† | — | |
| Renjo La† | Khumbu | ~5,360† | 12-14† | — | |
| Tsurphu–Yangpachen | Tibet | 5,400 | 3-4 (45 km) | WH Moderate to Challenging | |
| Nubra (Sabu→Diskit)† | Ladakh | ~5,400† (TMI's "6,000" is doubtful) | 10-12 | TMI Moderate | |
| Rupal Face / Herrligkoffer BC | Pakistan Himalaya | not stated; Mazeno La 5,400 optional | 6-9 | A&B Moderate-hard; Apricot "moderate expertise" | Glacier-snout crossings (T4) |
| Mera La trek (no summit)† | Khumbu | ~5,415† | 12-15† | — | |
| Annapurna Circuit (incl. road-free NATT) | Nepal | 5,416 (Thorong La) | 13-20 | LWH Moderate to Challenging; BRS 5 | Tilicho side trip ~4,919† |
| Kang La (Miyar–Padum)† | Lahaul→Zanskar | ~5,450† | — | — | Glacier† (Level 5 if confirmed) |
| Everest Base Camp | Khumbu | 5,545 (Kala Patthar; 5,644† elsewhere) | 12-15 | IH Difficult; BRS 5; Nepali operators "Moderate"† | Khumbu guide rule disputed |
| Jiri / Shivalaya → EBC† | Nepal | 5,545-5,644† | 19-24† | — | |
| Parang La† | Spiti→Ladakh | ~5,580† | 7-9† | TMI Difficult (Rumtse–Kibber) | Glacier on the Spiti side† |
| Shishapangma BC† | Tibet | ~5,000-5,600† | — | — | Access not researched |
| Hemis–Padum | Ladakh→Zanskar | 5,150 | 14-16 | G2L Moderate-Challenging | 4↑ |
| Lamayuru–Padum† | Ladakh→Zanskar | ~5,000† (7 passes) | 10-20 | TMI Difficult | 4↑ |
| Makalu BC | East Nepal | 4,870 | 14-21 | NHT Strenuous; Horizon Difficult; AH Strenuous | Camping plus herders' teahouses; 4↑ |
| Limi Valley | Nepal, Humla | 4,900 / 4,990 | ~15-18 | kimkim moderate to strenuous | Camping; restricted area; 4↑ |
| Api–Saipal BC | Far-west Nepal | 4,930 (page header says 3,930) | 28 | WNT "Technical Challenging" / "Moderate to Challenging" | Mixed camping; restricted area; 4↑ |
| Kanchenjunga North BC | East Nepal | 5,143 | 15-19† | NHT Strenuous to challenging; AH Challenging | Restricted area; glacial terrain near Pangpema; 4↑ |
| Kanchenjunga Circuit | East Nepal | 5,143 | 20-25 | NHT Strenuous to challenging; AH Challenging | 4↑ |
| Upper Dolpo | Nepal, Dolpa | 5,151 (Kang La) | 27 | kimkim "challenging" and "strenuous" | Camping; US$500 for 10 days then US$50/day; 4↑ |
| Lumba Sumba | East Nepal | 5,160 / 5,177 | 18-25 (~200 km) | Breeze Moderate; Horizon "very strenuous, borderline mountaineering" | Camping; **the largest disagreement in Nepal**; 4↑ |
| Lower Dolpo | Nepal, Dolpa | 5,309 (Numa La) | 18 | TIN Strenuous (4 of 5) | Camping; restricted area; 4↑ |
| EBC + Gokyo + Cho La | Khumbu | 5,545; Cho La 5,350 (5,420†) | 17 (128 km) | BRS 5 | Icy Cho La; 4↑ |
| Everest Three Passes | Khumbu | 5,550 (Chhukung Ri); Kongma La ~5,535† | 18-23 | NHT Challenging | Moraine, icy Cho La; 4↑ (the hardest teahouse trek) |
| Chadar (frozen Zanskar) | Ladakh | 3,900 | 8-9 | G2L Challenging (cold); BRS 5 | Special-hazard minimum (ice). **2026 season cancelled**; 2027 not announced |

### Level 5 — Very hard / semi-technical

| Trek | Where | High point (m) | Days | Operator grades | Notes and status |
|---|---|---|---|---|---|
| Panpatia Col | Uttarakhand | 5,260 | 14 (pkg) | TMI tough | Crevassed glacier, rope team |
| Lamkhaga Pass | Uttarakhand→Himachal | 5,286 | 9-11 | TMI tough | Glacier, crevasses, rope; very remote; foreigners need PAP/ILP |
| Pin Parvati Pass | Himachal, Kullu→Spiti | 5,319 | 8-11 | TTH Challenging; TT Difficult; BRS 6 | Glacier and crevasses near the pass† |
| Dhaulagiri Circuit | Nepal | 5,360 (French Pass) or ~5,200 (Dhampus) | 14-23 | LWH Challenging+; MIQ "one of Nepal's most demanding" | Ropes on days 8 and 11, crampons, ice axe, helmet; camping |
| Borasu Pass† | Uttarakhand→Himachal | ~5,450† | 7 | BRS 5; IH DIY "difficult" | Glacier, crevasses, rope† |
| Auden's Col | Uttarakhand | 5,490 | 18 (pkg) | IH DIY "difficult"; BRS 6 | Crevassed Khatling glacier, technical col |
| Snowman Trek | Bhutan | 5,230 (infobox); 5,470 (race) | 24-30 (347 km, 11 passes) | LP Hard; kimkim Challenging | Camps above 5,000 m; "fewer than half" finish |
| Dhumdhar Kandi Pass | Uttarakhand | 5,608 | 14-15 | TMI tough | Glacier pass |
| Kailash kora | Tibet, Ngari | 5,630 / 5,650 (Drolma La) | 3 (52 km) | WH Moderate to challenging; TTO "daunting" | One step above the operator words. Usually closes ~25 Oct; TTP, Alien's and Military permits |
| Tashi Lapcha (Rolwaling) | East Nepal | 5,755 | 15-18 | TIN Very Strenuous (5 of 5) | Glacier, rock scramble, tents |
| Amphu Labtsa | Khumbu | 5,845 | 18-22† | — | Camping |
| Kalindi Khal | Uttarakhand | 5,946 | 14-18 | TMI tough; BRS 6 | Crevassed glacier. **No new permits** after Nov 2026 |
| Saribung Pass† | Nepal, Mustang | ~6,042† | 22† | — | Technical† |
| Makalu → Everest (Sherpani Col / West Col) | East Nepal | 6,143 | 21+ | Horizon "very strenuous, borderline mountaineering" | |
| GHT East high route† | East Nepal | 6,143 | 40-50+† | — | |
| EBC → Advanced BC (north) | Tibet | 6,340 / 6,500 | 5 | — | **Closed: no permits since 2018** |

**Trekking peaks are a climb, not a trek, so they sit above the scale.** List them separately: Mera Peak 6,476 m (Alpine PD) and Island Peak 6,189 m (Alpine PD+, a fixed-rope headwall at 45-50°), both of which need a Nepal Mountaineering Association permit ([We Seek Travel](https://www.weseektravel.com/mera-peak-vs-island-peak/)); Friendship Peak 5,289 m and Kanamo 5,960 m ([TravelTriangle](https://traveltriangle.com/blog/trekking-places-in-himachal/)); Yunam ~6,110 m†; Stok Kangri 6,153 m, where summit access is reported banned but the sources conflict on dates ([Wikipedia](https://en.wikipedia.org/wiki/Stok_Kangri)); and Kang Yatse 6,400 m and Dzo Jongo 6,280 m ([go2ladakh](https://www.go2ladakh.in/blogs/trekking-in-ladakh/)).

### Pakistan's Karakoram and Hindu Kush, shown separately

Only five or six of Pakistan's documented treks are in the Himalaya proper: the Nanga Parbat base camps, Deosai, and Neelum and Kaghan. They appear in the main tables above. Everything famous (K2, Concordia, Snow Lake, Shimshal) is Karakoram, and Chitral is Hindu Kush ([Atlas & Boots](https://www.atlasandboots.com/best-treks-in-pakistan/)).

| Level | Trek | Range | High point (m) | Days | Operator grades | Notes and status |
|---|---|---|---|---|---|---|
| 1 | Naltar Lakes | KAR / Hindu Raj edge | ~3,000 | day | BBP Easy | On the 3,000 m line |
| 1 | Baskochi Meadows | KAR | not stated | day (3 h) | BBP Moderate | Little water |
| 2 | Passu Glacier / Borith Lake | KAR | not stated | day (3-6 h) | Dawn Novice; BBP Easy/intermediate | Loose moraine scramble |
| 2 | Ultar Meadows† | KAR | ~3,300† | day-2† | — | |
| 2 | Haramosh / Kutwal Lake† | KAR | ~3,300† (Haramosh La ~4,800†) | 4-6† | — | |
| 2 | Kalash valleys† | HK | ~3,000-3,500† | 2-4† | — | Restricted; UK warns of cross-border risk south and west of Chitral |
| 2 | Shandur† | HK / Hindu Raj | ~3,700† | 2-3† | — | |
| 3 | Rakaposhi BC | KAR | ~4,000 | 2-4 | A&B Moderate; BBP Medium | Steep moraine at the start; open zone |
| 3 | Barah Broq | KAR | 4,300 (Moses Peak 5,350 optional) | 4 | BBP Medium | |
| 3 | Broghil → Karambar Lake | HK / KAR divide | ~4,300† | 2-3 | BBP Medium/Hard | Remote; borders the Wakhan Corridor |
| 3 | Masherbrum BC† | KAR | ~4,200-4,500† | 5-7† | — | Restricted (Hushe) |
| 3-4 | Thalle La | KAR | 4,572 or 4,800 (Shingkang 5,100) | 4 | Apricot "one of the easiest" | Level depends on which height is right |
| 4 | Patundas | KAR | 4,170 | 2-3 | BBP Medium-Hard | Crosses Passu Glacier |
| 4 | Batura Glacier† | KAR | ~3,500-4,000† | 5-8† | — | Glacier crossing† |
| 4 | Rush Lake | KAR | 4,694 | 4-6† | IG Difficult | Glacier walking† |
| 4 | Tirich Mir BC | HK | ~4,700 | ~8 | Apricot Strenuous | Moraine; restricted |
| 4 | Shimshal Pass | KAR | 4,735 | 6 or 15-18 (different routes) | BBP Hard; IG Difficult; Dawn "Moderate" but "strenuous" | Precarious inclines |
| 4↑ | K2 BC / Concordia (out and back) | KAR | ~5,000 | 12-14 | IG Difficult; BBP Hard; Dawn "Amateur" | Long glacier walk; CKNP core zone (no solo trekking); restricted |
| 4 | Chillinji / Karambar crossing† | HK / KAR | ~5,200† | 8-12† | — | Restricted |
| 5 | Biafo–Hispar / Snow Lake | KAR | 5,150 | 10-20 | A&B Hard; Dawn Expert | Crevasses, roped travel; CKNP core zone |
| 5 | Snow Lake out and back† | KAR | ~4,800-5,000† | 10-12† | — | Roped glacier† |
| 5 | Gondogoro La (Baltoro → Hushe) | KAR | 5,585 | 12-14 | A&B Very hard; GB Tourism "Class 4 climbing with crampons" | Up to 300 m of fixed rope, slopes to 50°; ropes in place only late June to late August |

## December 2026: what is closed, restricted or guide-only

**India.**
- **Kashmir is the biggest gap.** After the April 2025 Pahalgam attack, 48-50 of the valley's 87 destinations closed. By September 2026, the KGL circuit, Tarsar Marsar and the Kishtwar–Ladakh trail were still shut, while **Naranag–Gangabal reopened on 31 August 2026** ([Kashmir Observer](https://kashmirobserver.net/2026/09/03/kashmirs-trekking-ban-left-a-legal-fight-in-its-wake/)).
- A November 2026 roundup lists Tarsar Marsar, Kolahoi, the Great Lakes and Kounsarnag as closed "until further orders", and KGL and the Sonamarg area as "Restricted" ([everythingkashmir](https://everythingkashmir.com/plan/is-kashmir-safe)). Indiahikes has called off KGL and Tarsar Marsar for 2026 ([Indiahikes KGL](https://indiahikes.com/trek/kashmir-great-lakes)).
- **Gangotri: no high permits.** By 3 November 2026, Gangotri National Park had stopped issuing permits above 4,000 m. Movement to Gaumukh–Tapovan was prohibited, and no new permits were issued for Kedartal, Kalindi Khal or Udankol. This followed the 27 October avalanche that left eight members of a Kedartal party missing ([ThePrint](https://theprint.in/india/sdrf-to-send-reinforcements-as-search-for-eight-missing-kedartal-trekkers-continues/3089174/)). The suspension is described as lasting "until weather improves", so its 2027 status is unknown.
- **Uttarakhand meadows open again.** The Supreme Court set aside the 2018 ban on camping on the bugyals (high meadows) on 20 July 2026, so Roopkund, Ali–Bedni and Dayara can camp there again ([Himalaya Trekker](https://himalayatrekker.com/trek-updates/bugyal-camping-ban-lifted-in-uttarakhand-2026/)). The Nanda Devi inner sanctuary stays closed.
- **Kangra winter ban.** Kangra district bans trekking at 2,500 m and above from 20 December 2026. Kareri, Triund and Adi Himani Chamunda are allowed only with prior approval from the district police chief, which in practice closes Indrahar ([UNI India](https://www.uniindia.com/north-india/himachal-kangra-trekking-ban/273362)).
- **Kheerganga** bans camping ([Tribune](https://www.tribuneindia.com/news/himachal/camping-prohibited-in-kullus-kheerganga-area-638633)).
- **Chadar 2026 was suspended** because the Zanskar never froze firmly enough ([Newsgram](https://www.newsgram.com/amp/story/ladakh/2026/04/14/chadar-trek-cancellation-ladakh-economy-climate-impact)). No source announces January 2027.
- **Goechala.** In Sikkim the **Goecha La pass "is no longer open to trekkers"**, and the trek now ends at Viewpoint 1 (~4,600 m). Foreigners must trek in groups of two or more and need an Inner Line Permit and a Rs 2,500 special permit; several nationalities are barred ([Indiahikes Goechala](https://indiahikes.com/trek/goechala)).
- **Arunachal.** Foreigners need a Protected Area Permit. A reported relaxation allows single foreigners in Tawang, West Kameng and Lower Subansiri, but the article's date is unclear ([Eastern Mirror](https://www.easternmirrornagaland.com/mha-approves-relaxation-of-protected-area-regime-in-arunachal-pradesh)).

**Nepal.**
- **The national guide rule.** Since 1 April 2023, a licensed guide has been mandatory for foreigners in national parks and conservation areas ([Kathmandu Post](https://kathmandupost.com/money/2023/03/14/nepal-ends-solo-trekking-era-everest-region-is-an-exception)). On Annapurna and Langtang it has been loosely enforced, though only anecdotal reports to early 2025 support that ([In Your Pocket](https://www.inyourpocket.com/nepal/articles/do-you-need-a-guide-to-trek-in-nepal)).
- **Khumbu is disputed.** A November 2026 checkpoint report says no guide is required there ([Entrepreneur](https://www.entrepreneur.com/business-news/mosaic-adventure-updates-everest-base-camp-trek-guide-for-2027-as-flight-permit-and-crowd-changes-reshape-trek-planning)). An agency blog says the rule is "rigorously enforced in 2026" ([PRS Group](https://travels.prsgroupnepal.com/nepal-trekking-permits-2026/)). Both are commercial sources.
- **Restricted areas.** Since 22 March 2026, solo foreigners can get restricted-area permits, but they still need a licensed guide and an agency, with **at most seven trekkers per guide** ([Kathmandu Post](https://kathmandupost.com/national/2026/03/22/immigration-eases-rules-for-solo-trekkers-in-restricted-areas)).
- **Fees.** Upper Mustang moved from US$500 per 10 days to **US$50 per day**, pending an amendment, and the start date has not been confirmed. Upper Dolpo stays at US$500 for the first 10 days, then US$50 a day ([Kathmandu Post](https://kathmandupost.com/money/2025/11/20/nepal-scraps-500-upper-mustang-trekking-fee-for-foreigners-sets-50-daily)).

**Bhutan, Tibet, Pakistan.**
- **Bhutan.** The Sustainable Development Fee is **US$100 per night through 31 December 2029** ([VisasNews](https://visasnews.com/en/bhutan-extends-50-tourist-fee-discount-through-2029/)), and "for trekking tours, a licensed trekking guide is mandatory" under an April 2026 notice ([Bhutan DoT](https://a.storyblok.com/f/171618/x/d7788a48d0/notification-on-mandatory-tour-guide-requiremement.pdf)). The Snowman therefore carries roughly US$2,400-3,000 in fees alone.
- **Tibet.** Foreigners cannot travel independently. Every trek needs a licensed agency and the Tibet Travel Permit, and Kailash (Ngari) also needs Alien's Travel and Military permits ([Windhorse](https://windhorsetour.com/tibet-travel-tips/tibet-trekking)). The north-side EBC → Advanced Base Camp permit has been unavailable since 2018 ([TibetTravel.org](https://www.tibettravel.org/everest-base-camp-trek-in-tibet/tibet-ebc-trekking-routes.html)). The Hilsa route to Kailash ran in 2026, but mainly for Indian pilgrims arriving by helicopter, so treat it as a pilgrimage route, not a trek ([Kathmandu Post](https://kathmandupost.com/national/2026/05/15/kailash-mansarovar-pilgrimage-season-begins)).
- **Pakistan: UK travel advice.** The UK advice, updated in December 2026, advises **against all but essential travel to AJK**, which covers Ratti Gali and Chitta Katha. It also advises against all travel within 10 miles of the Line of Control, on the KKH between Mansehra and Chilas (the road to Fairy Meadows), and on the N45 to Chitral ([FCDO](https://gov.uk/foreign-travel-advice/pakistan/regional-risks)).
- **Pakistan: permits.** Restricted Karakoram routes need a permit through a licensed operator, plus a guide and porter. The CKNP core zone bans solo trekking ([CKNP](https://www.cknp.org/visiting-cknp-permits-season-logistics/)). Permit fees roughly tripled in 2025 and caused a shutdown ([ExplorersWeb](https://explorersweb.com/trekkers-and-climbers-stranded-amid-pakistan-permit-dispute/)).

## Where sources disagree and what is unverified

**Grades.** Operators disagree most on a handful of treks, and the scale settles most of them:
- **Nag Tibba:** Indiahikes Moderate vs Bikat 1 ([Indiahikes Moderate](https://indiahikes.com/difficulty/moderate)).
- **Kedartal:** Indiahikes Difficult vs Bikat 4.
- **Lumba Sumba:** Breeze "Moderate" vs Horizon "very strenuous, borderline mountaineering" ([Horizon](https://horizonguides.com/nepal/trekking/treks-in-makalu)).
- **Goechala:** Indiahikes Difficult vs TourMyIndia Moderate.
- **Jomolhari:** kimkim Easy vs Lonely Planet Medium-hard.
- **Ganden–Samye:** Windhorse "Moderate to difficult" vs TibetTravel "leisure trek".
- **K2 Base Camp:** Dawn files it under "Amateur", while others call it Hard or Difficult.

There is also a pattern. Nepali operators grade down (Manaslu "Moderate", Numbur "Moderate", Timbung Pokhari "Easy" at 4,335 m), and Indian and Western operators grade up. **The scale's largest gap with operators is Ladakh**. go2ladakh calls Lamayuru–Alchi (4,900 m) and Ripchar (4,800 m) "Easy-Moderate", and TourMyIndia calls Spituk–Stok "Easy", probably because Ladakh treks start from 3,300-3,600 m and their high point is touched only briefly. The highest point alone may over-grade these routes. Once sleeping altitudes are in the data, the owner could consider a rule that softens one-day crossings of 4,800-5,200 m when the trek sleeps well below them.

**Superseded values.** indian_operator_grades.md supersedes the older Indiahikes values in uttarakhand.md. Indiahikes now grades **Har Ki Dun, Kuari Pass and Valley of Flowers Moderate** (they were Easy-Moderate, marked †) and Nag Tibba Moderate, and it confirms Rupin Pass as Moderate-Difficult. The tables above use these current grades. Indiahikes appears to have moved its middle grades up: nothing on its Moderate list is below 9,900 ft ([Indiahikes Moderate](https://indiahikes.com/difficulty/moderate)).

**Heights.** Sources disagree on many heights. The app should store its own DEM-derived value and show the operator figure as secondary.

| Point | Figures in sources |
|---|---|
| Larkya La | 5,106 or 5,213 m |
| Dhaulagiri high point | French Pass 5,360 or Dhampus ~5,200 m |
| Kala Patthar | 5,545 or 5,644† m |
| Cho La | 5,350 or 5,420† m |
| Lumba Sumba La | 5,160, 5,177 or 5,320 m |
| Bali Pass | 4,940 or 4,800 m |
| Gaumukh–Tapovan | 4,329 or 4,880 m |
| Beas Kund | 3,893 or 3,700 m |
| Kailash Drolma La | 5,630 or 5,650 m |
| Snowman high point | 5,230 or 5,470 m |
| Shingo La | 5,090 m, or 4,060 m (likely an error) |
| Lower Dolpo passes | 5,309 / 5,169 m, ~100 m higher than the older † values |
| KGL Gadsar Pass | 13,715 vs 13,800 ft on the same page |

**Unverified rows.** Every † row and figure comes from researchers' background knowledge that no fetched source confirmed. The notes say so in each file, and the web-fetch budget ran out before they could be checked.
- **Whole rows unverified:** Poon Hill, Helambu, Mohare Danda, Rara, Tsum, Arun Valley, Milke Danda, Sandakpur, Kalinchowk, Everest View, Gokyo, Renjo La, Jiri route, Amphu Labtsa's days, the GHT East high route, Saribung, most Bhutan pass heights, Varsey, Namtso's altitude, Shishapangma, about twenty smaller Uttarakhand and Himachal routes, and the Pakistan "unverified" table.
- **Terrain drivers:** most Uttarakhand drivers (Spider Wall, the Bali Pass gully, Junargali ice) are also unchecked, and so are the Himachal pass hazards (Pin Parvati crevasses, the Buran rappel).
- **No usable data at all:** Gurez, Paddar, Kounsarnag, Mechuka, Dibang, Tawang, Talle Valley, Nub Tshonapatra, Lunana, Gangkhar Puensum BC and the Trans Bhutan Trail. These routes exist, but the notes give nothing to grade them with.

## What the app needs to compute grades itself

No open, graded dataset of Himalayan treks was found. Operator lists are proprietary and inconsistent, so the grade has to be computed. The inputs for each route are:
- **Geometry from OSM**, which is already the repo's only trail source, with its `sac_scale` and `trail_visibility` tags ([OSM wiki](https://wiki.openstreetmap.org/wiki/Key:sac_scale)).
- **A DEM sampled along the line.** The Terrarium height tiles the map already loads would work.
- **The stage endpoints (sleeping places)** for each published itinerary.

From these, the app can compute the highest point, the highest sleeping altitude, nights at 4,000 m and at 5,000 m or higher, total ascent, effort-km for each stage, and the CDC 500 m check. Days from the nearest road can come from distance to an OSM `highway` that cars can use. Glacier crossings can come from intersections with `natural=glacier`, and passes from `mountain_pass=yes`. The terrain axis takes the highest `sac_scale` value along the route.

**Two gaps remain.** First, nobody has measured `sac_scale` coverage on Himalayan trails. An Overpass or taginfo count over the Himalayan bounding box is the first job, and untagged routes will need a curated flag (crevassed glacier, fixed rope, crampons, frozen river). Second, the thresholds above have not been tested on real tracks. The notes already hold about 15 treks graded by both Indiahikes and Bikat, plus EBC, the Annapurna Circuit and Goechala. Those are a ready calibration set: compute them, then adjust the thresholds until most treks land within one level of the operator grades.

## Conclusion

Operators already grade by the same few inputs, just not consistently, and a max-of-axes scale reproduces their ordering better than any single operator's labels. The tables above are a starting point, not yet ready to ship as fact. Roughly a third of the rows depend on † values, and almost none have per-day effort data, which is exactly the axis that separates Sandakphu or Goechala from treks of the same height. That makes computation from OSM and DEM data the real product: it replaces disputed operator heights with one canonical figure, and every grade can show its reasons (altitude, hardest day, terrain, remoteness).

Status matters as much as difficulty this winter. Kashmir, Gangotri above 4,000 m, Kangra in winter, Chadar and the Goecha La pass are all closed or limited, and the rules change by notice. So each closure should be a dated field with a source, shown beside the grade and never baked into it.

### Source key

- **IH**: Indiahikes ([Moderate list](https://indiahikes.com/difficulty/moderate), [Easy-Moderate](https://indiahikes.com/difficulty/easy-moderate), [Difficult](https://www.indiahikes.com/difficulty/difficult/), [moderate-difficult tag](https://indiahikes.com/tag/moderate-difficult), [Himachal list](https://indiahikes.com/list-of-all-the-best-treks-in-india-across-24-states/list-of-best-treks-in-himachal-pradesh), [Warwan](https://indiahikes.com/trek/warwan-valley), [Tarsar Marsar](https://indiahikes.com/our-trecks/tarsar-marsar), [EBC](https://indiahikes.com/trek/everest-base-camp-trek-nepal))
- **BRS**: [Bikat Rating Scale](https://www.bikatadventures.com/Home/Blog/Bikat-Rating-Scale) (levels 1-3 Easy, 4 Moderate, 5-6 Difficult, 7-8 Pro)
- **TTH**: [Trek The Himalayas](https://trekthehimalayas.com/region/himachal-pradesh)
- **TT**: [TravelTriangle](https://traveltriangle.com/blog/trekking-places-in-himachal/)
- **TMI**: Tour My India ([Uttarakhand](https://www.tourmyindia.com/treks/tough-treks-in-uttarakhand.html), [Ladakh](https://www.tourmyindia.com/blog/top-25-treks-in-ladakh-himalaya-region/), [Sikkim](https://www.tourmyindia.com/treks/trekking-in-sikkim.html))
- **G2L**: [go2ladakh](https://www.go2ladakh.in/blogs/trekking-in-ladakh/)
- **TV**: [travelihood](https://travelihood.com/guides/trekking-in-kashmir/)
- **LWH**: [The Longest Way Home](https://www.thelongestwayhome.com/travel-resources/trekking/list-of-treks-in-nepal-with-maps.html) ([Ganja La](https://thelongestwayhome.com/travel-resources/trekking/ganja-la-pass-trek.html))
- **NHT**: Nepal Hiking Team ([comparison](https://www.nepalhikingteam.com/makalu-vs-kanchenjunga-vs-everest-trek), [Manaslu](https://www.nepalhikingteam.com/manaslu-circuit-trek-permit), [Tamang Heritage](https://nepalhikingteam.com/package/tamang-heritage-trail))
- **NAT**: [Nepal Alternative Treks](https://nepalalternativetreks.com/ruby-valley-trekking-difficulty/)
- **AH**: [Altitude Himalaya](https://altitudehimalaya.com/nepal/treks/eastern-nepal)
- **AA**: [Adventure Alternative](https://www.adventurealternative.com/nepal/trekking/pikey-peak-dudhkunda-lake-trek/)
- **Breeze**: Breeze Adventure ([Lumba Sumba](https://www.breezeadventure.com/blog/lumba-sumba-pass-trek), [Numbur](https://www.breezeadventure.com/numbur-cheese-circuit-trek))
- **Horizon**: [Horizon Guides](https://horizonguides.com/nepal/trekking/treks-in-makalu)
- **TIN**: trekking-in-nepal.net ([Tashi Lapcha](https://www.trekking-in-nepal.net/en/trip/rolwaling-tashi-lapcha-pass-trek), [Lower Dolpo](https://www.trekking-in-nepal.net/en/trip/lower-dolpo-trek))
- **MIQ**: [Mountain IQ](https://www.mountainiq.com/guides/trekking-in-nepal/routes/dhaulagiri-circuit-trek/)
- **kimkim**: kimkim ([Upper Dolpo](https://kimkim.com/c/upper-dolpo-trek), [Limi](https://www.kimkim.com/c/limi-valley-trek-18-days), [Bhutan](https://www.kimkim.com/c/best-multi-day-treks-in-bhutan))
- **WNT**: [Western Nepal Treks](https://westernnepaltreks.com/api-saipal-base-camp-trek.html)
- **LP**: [Lonely Planet Bhutan treks](https://media.lonelyplanet.com/ebookmaps/Bhutan/best-treks-ann-plan.pdf)
- **WH**: [Windhorse Tour](https://windhorsetour.com/tibet-travel-tips/tibet-trekking)
- **TTO**: TibetTravel.org ([routes](https://www.tibettravel.org/everest-base-camp-trek-in-tibet/tibet-ebc-trekking-routes.html), [top 10](https://www.tibettravel.org/tibet-travel-advice/top-10-tibet-trekking-routes.html))
- **Trekup**: [Trekup India, Bailey Trail](https://trekupindia.com/trek/bailey-trail)
- **A&B**: [Atlas & Boots](https://www.atlasandboots.com/best-treks-in-pakistan/)
- **BBP**: [Broke Backpacker](https://www.thebrokebackpacker.com/hikes-in-pakistan/)
- **IG**: [IndyGuide](https://indyguide.com/article/pakistans-best-treks-from-k2-base-camp-to-ratti-gali-lake)
- **Dawn**: [Dawn](https://www.dawn.com/news/1345679)
- **Apricot**: Apricot Tours ([Tirich Mir](https://www.apricottours.pk/tours/tirich-mir-base-camp-trek-chitral-cost-price/), [Thalle La](https://www.apricottours.pk/tours/thalle-la-trek/), [Rupal](https://www.apricottours.pk/tours/nanga-parbat-rupal-face-trek/))
- **GB Tourism quote**: via [Friday Times](https://www.thefridaytimes.com/10-Nov-2026/beyond-k2-base-camp-pass-decides-trek)
