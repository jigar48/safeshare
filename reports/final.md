# Final set: 122 pictures

| Type | Private details | Found | Missed | Of those, partly covered | Wrongly covered |
|---|---|---|---|---|---|
| Faces | 62 | 53 (85%) | 9 | 2 | 19 |
| Names | 202 | 163 (81%) | 39 | 0 | 13 |
| Addresses | 48 | 43 (90%) | 5 | 5 | 0 |
| Phone numbers | 49 | 43 (88%) | 6 | 6 | 0 |
| Emails | 30 | 29 (97%) | 1 | 1 | 0 |
| Birth dates | 26 | 24 (92%) | 2 | 0 | 0 |
| Card, bank and ID numbers | 64 | 47 (73%) | 17 | 5 | 5 |
| QR codes and barcodes | 23 | 22 (96%) | 1 | 0 | 0 |
| **All** | **504** | **424 (84%)** | **80** | **19** | **37** |

| Picture | Pictures | Found | Wrongly covered | Pictures with every detail found |
|---|---|---|---|---|
| Clean scans | 12 | 47 of 55 (85%) | 2 | 7 |
| Phone photos | 12 | 46 of 52 (88%) | 0 | 8 |
| Tilted | 12 | 51 of 61 (84%) | 3 | 6 |
| Dark | 12 | 49 of 56 (88%) | 9 | 7 |
| Blurry | 12 | 43 of 55 (78%) | 3 | 6 |
| Folded | 12 | 47 of 55 (85%) | 1 | 6 |
| Small text | 12 | 48 of 58 (83%) | 2 | 7 |
| Busy background | 12 | 49 of 56 (88%) | 2 | 7 |
| Several faces | 12 | 44 of 56 (79%) | 12 | 5 |
| Nothing private | 14 | nothing to find | 3 | - |

Ordinary words covered by mistake: 54 of 3054 (1.8%).
Time per picture: 3.3 seconds in the middle, 7.9 at most, on 4 cores (Intel(R) Xeon(R) Processor @ 2.10GHz).

## Every mistake

```
002-clean-payslip  MISSED number "QQ 86 60 10 D" 88%
002-clean-payslip  MISSED number "89630556" 0%
002-clean-payslip  WRONG  name "" (Name next to a label)
002-clean-payslip  WRONG  number "" (Number next to an account or ID label)
003-clean-passport  MISSED name "WEISS" 0%
003-clean-passport  MISSED name "FLORIAN" 0%
006-clean-badge  MISSED name "Ian McAllister" 0%
008-clean-insurance  MISSED name "Ian McAllister" 0%
008-clean-insurance  MISSED phone "1-800-555-0194" 88%
009-clean-taxletter  MISSED address "5166 QUARRY BEND / FRESNO, CA 93721" 0,100%
013-phone-badge  MISSED name "Marguerite Delacroix" 0,0%
015-phone-insurance  MISSED phone "1-800-555-0156" 88%
022-phone-licence  MISSED number "D378-4287-8064" 0%
022-phone-licence  MISSED name "ABERNATHY" 0%
022-phone-licence  MISSED name "CHLOE" 0%
023-phone-postcard  MISSED name "Derek" 0%
027-tilted-thread  MISSED name "Wen Huang" 0%
027-tilted-thread  WRONG  name "" (Part of a name found elsewhere on the page)
029-tilted-licence  MISSED number "D732-1637-3304" 0%
029-tilted-licence  MISSED name "O'ROURKE" 0%
029-tilted-licence  MISSED name "SIOBHÁN" 0%
030-tilted-postcard  MISSED name "Wen" 0%
034-tilted-payslip  MISSED number "QQ 87 78 33 A" 88%
034-tilted-payslip  MISSED number "41023344" 0%
034-tilted-payslip  WRONG  name "" (Name next to a label)
034-tilted-payslip  WRONG  number "" (Number next to an account or ID label)
035-tilted-passport  MISSED name "DUBE" 0%
035-tilted-passport  MISSED name "ZANELE" 0%
036-tilted-parcel  MISSED code "" 0%
037-dark-postcard  MISSED name "Hope" 0%
039-dark-door  MISSED name "Ian McAllister" 0%
041-dark-payslip  MISSED number "QQ 22 40 96 C" 90%
041-dark-payslip  MISSED number "21460126" 0%
041-dark-payslip  WRONG  name "" (Name next to a label)
041-dark-payslip  WRONG  number "" (Number next to an account or ID label)
042-dark-passport  MISSED name "MORALES" 0%
042-dark-passport  MISSED name "JOAQUÍN" 0%
043-dark-parcel  WRONG  face "" (Small face in the background)
043-dark-parcel  WRONG  face "" (Small face in the background)
043-dark-parcel  WRONG  face "" (Small face in the background)
046-dark-booking  WRONG  face "" (Small face in the background)
046-dark-booking  WRONG  face "" (Small face in the background)
046-dark-booking  WRONG  face "" (Small face in the background)
046-dark-booking  WRONG  face "" (Small face in the background)
047-dark-insurance  MISSED phone "1-800-555-0126" 88%
049-blurry-passport  WRONG  face "" (Face)
049-blurry-passport  WRONG  face "" (Face)
053-blurry-booking  MISSED name "Dmitri Sokolov" 0%
053-blurry-booking  MISSED name "Dmitri" 0%
054-blurry-insurance  MISSED phone "1-800-555-0182" 88%
055-blurry-taxletter  MISSED name "ANJALI DESHMUKH" 0%
055-blurry-taxletter  MISSED address "8818 ORCHARD HILL ROAD / RENO, NV 89501" 100,0%
055-blurry-taxletter  MISSED number "998-16-3901" 0%
055-blurry-taxletter  MISSED number "013938596" 0%
058-blurry-cv  MISSED address "8645 Quarry Bend, Fresno, CA 93721" 50%
058-blurry-cv  MISSED name "Tariq Haddad" 0%
059-blurry-thread  MISSED name "Hope Winslow" 0%
059-blurry-thread  MISSED email "dmitri.sokolov@post.example.com" 81%
059-blurry-thread  WRONG  name "" (Part of a name found elsewhere on the page)
060-blurry-lab  MISSED number "22820600" 0%
061-folded-insurance  MISSED phone "1-800-555-0132" 88%
066-folded-thread  MISSED name "Mark Castellano" 0%
066-folded-thread  WRONG  name "" (Part of a name found elsewhere on the page)
068-folded-licence  MISSED number "K012-1766-6128" 0%
068-folded-licence  MISSED name "NGUYEN" 0%
069-folded-postcard  MISSED name "Siobhán" 0%
071-folded-door  MISSED name "Ian McAllister" 0%
071-folded-door  MISSED name "Ian McAllister" 0%
072-folded-prescription  MISSED name "Wen Huang" 0%
074-small-lab  MISSED birth "25 October 1995" 0%
075-small-licence  MISSED number "K327-2610-2016" 0%
075-small-licence  MISSED name "ADEYEMI" 0%
075-small-licence  MISSED name "OLUWASEUN" 0%
076-small-postcard  MISSED name "Mark" 0%
076-small-postcard  MISSED address "1659 Quarry Bend / Savannah, GA 31401" 0,100%
080-small-payslip  MISSED number "QQ 57 09 94 A" 90%
080-small-payslip  MISSED number "49803088" 0%
080-small-payslip  WRONG  name "" (Name next to a label)
080-small-payslip  WRONG  number "" (Number next to an account or ID label)
081-small-passport  MISSED name "PEMBERTON" 0%
081-small-passport  MISSED name "ROSE" 0%
087-busy-payslip  MISSED number "QQ 13 84 53 C" 88%
087-busy-payslip  MISSED number "56884728" 0%
087-busy-payslip  WRONG  name "" (Name next to a label)
087-busy-payslip  WRONG  number "" (Number next to an account or ID label)
088-busy-passport  MISSED name "PEMBERTON" 0%
088-busy-passport  MISSED name "ROSE" 0%
090-busy-permission  MISSED birth "10.06.1963" 0%
093-busy-insurance  MISSED phone "1-800-555-0117" 88%
096-busy-delivery  MISSED address "3701 Quarry Bend / Reno, NV 89501" 0,100%
105-faces-94dbe777139a920a  MISSED face "" 0%
106-faces-a67d4c477270b0ec  WRONG  name "" (First name and surname)
106-faces-a67d4c477270b0ec  WRONG  name "" (First name and surname)
106-faces-a67d4c477270b0ec  WRONG  name "" (First name and surname)
106-faces-a67d4c477270b0ec  WRONG  name "" (First name and surname)
107-faces-c6eca1e7e03bf5f7  MISSED face "" 83%
108-faces-9b26d0c6cac455f5  MISSED face "" 0%
109-faces-90f16fc4854a4364  MISSED face "" 0%
109-faces-90f16fc4854a4364  MISSED face "" 0%
109-faces-90f16fc4854a4364  MISSED face "" 0%
109-faces-90f16fc4854a4364  WRONG  face "" (Small face in the background)
109-faces-90f16fc4854a4364  WRONG  face "" (Small face in the background)
109-faces-90f16fc4854a4364  WRONG  face "" (Small face in the background)
109-faces-90f16fc4854a4364  WRONG  face "" (Small face in the background)
110-faces-a9af34c14be1a956  MISSED face "" 0%
110-faces-a9af34c14be1a956  MISSED face "" 88%
110-faces-a9af34c14be1a956  WRONG  face "" (Small face in the background)
110-faces-a9af34c14be1a956  WRONG  face "" (Face)
112-faces-1d339bb09bb35477  WRONG  face "" (Face)
113-faces-a998c86881e92ad3  MISSED name "Jody" 0%
113-faces-a998c86881e92ad3  MISSED name "Jonny" 0%
113-faces-a998c86881e92ad3  MISSED name "Alia" 0%
114-faces-1eecb0f1e2b07d33  MISSED face "" 0%
114-faces-1eecb0f1e2b07d33  WRONG  face "" (Face)
116-nothing-5c6757756a6a067c  WRONG  face "" (Face)
121-nothing-39c57e23d5b15836  WRONG  face "" (Face)
122-nothing-3549daaca0d0556f  WRONG  name "" (First name and surname)
```
