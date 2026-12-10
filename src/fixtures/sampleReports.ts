/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Sample Report — FIXTURE SINTETIS (salinan deploy V27-DEPLOY).
 *
 * Format struktural IDENTIK dengan format asli operator NIT (section/subjudul,
 * hierarchy site-room, istilah, typo "Stanby"/"dB2"/"Co,Location", unit) —
 * tetapi SELURUH nilai teknis, tanggal, nomor ticket, dan identitas personil
 * adalah MILIK SENDIRI (bukan data operasional asli). Detail pemetaan asli→sintetis:
 * docs/ai/TEST_LOG.md blok "SANITIZED DEPLOY FIXTURE".
 * File corpus pendamping: "contoh inputan laporan tim/DAILY REPORT Perangkat & ALPRO NIT.txt"
 * (isi identik dengan literal ini).
 */

export const MASTER_SAMPLE_REPORT_TEXT = `DAILY REPORT Perangkat & ALPRO Network Indonesia Timur - Manado
Periode :Kamis,1 Oktober 2026

===========================
Kondisi Cuaca
CERAH
===========================
OSP SEA -US
Line 1 Davao (FP0110)
* TX : +14,1 dBm
* RX : +2,4 dBm 🆗
Line 2 Davao (FP0110)
* TX : +15,7 dBm
* RX : +0,9 dBm 🆗
Line 1 Guam (FP0220)
* TX : +12,8 dBm
* RX : -1,9 dBm 🆗
Line 2 Guam (FP0220)
* TX : +16,2 dBm
* RX : +4,3 dBm 🆗

Notes :⚠️[Ticket Dispatch INF2610010477] Optical power monitoring tetap dilakukan dari sisi CLS, status sistem SEA-US masih dalam penanganan subsea cable fault, dengan indikasi Shunt Fault + Fiber Break ±4.2 km dari CLS Kauditan berdasarkan evaluasi NEC dan hasil OTDR.

===========================
OSP IGG
FP1000 From MDO - To JRG
Line 1
* TX : +8,4 dB
* RX : -2,7 dBm 🆗
Line 2
* TX : +10,6 dBm
* RX : -3,4 dBm 🆗
FP2000 From PNK - To JRG
Line 1
* TX : +15,3 dBm
* RX : 4,1 dBm 🆗
Line 2
* TX : +13,8 dBm
* RX : -5,2 dBm 🆗
FP3000 From MDO - To BTM
Line 1
* TX : +7,6 dBm
* RX : -3,9 dBm 🆗
*Line
* TX : +11,4 dBm
* RX : -2,8 dBm 🆗

Notes : treshold tidak lebih dari -40 dBm dan +30 dB2

===========================
DWDM 6500 PNK-MDO
Line 1 (Working)🆗
From MDO - To PNK
* RX : -0,23 dBm
* TX : +15,8 dBm
From PNK - To MDO
* RX : -3,41 dBm
* TX : +16,2 dBm
Line 2 (Standby)🆗
From MDO - To PNK
* RX : -5,74 dBm
* TX : +15,9 dB
From PNK - To MDO
* RX : -6,88 dBm
* TX : +16,5 dBm

Notes :treshold tidak lebih dari -40 dBm dan +30 dBm

===========================
PFE SEA-US Status
*mA : -1248,6
*V : -0052
Conv Status
*Conv 1 : - mA : 1249
                    -V : 21
*Conv 2 : - mA : 1248
	           - V : 24
*Conv 3 : - mA : 1249
	           - V : 20
*Conv 4 : - mA : 1248
	           - V : 22
*Conv 5 : - mA : 1248
	           - V : 25
Notes : ⚠️ PFE SEA-US masih dalam kondisi abnormal akibat subsea cable fault. NEC meminta monitoring pada current sekitar -1240 mA untuk evaluasi kondisi dan menentukan urgensi Powered Switch BU. Monitoring PFE dan koordinasi dengan SEA-US NOC/NEC masih berlangsung

PFE BIFROST Status
*PU1 Status
*Output Voltage V : -1187
*Output Current mA : -1032
*PU Current mA : -561
*Battery V : 55,4
*PU2 Status
*Output Voltage V : -1194
*Output Current mA : -1029
*PU Current mA : -478
*Battery V : 56,2

===========================
A. Lokasi CLS KAUDITAN
1. Air Conditioner Temperature :
* R.SEA-US
PAC 1 (Working) | PAC 2 (Stanby) 20°C
* R. Rectifier 1
PAC 1 (Working) | PAC 2 (Stanby) 21°C
* R. Rectifier 2
PAC 1 (Working) | PAC 2 (Stanby) 24°C
* R.NMS
PAC 1 (Working) | PAC 2 (Standby) 18°C
2. BBM GENSET
* Daily tank : 265 Liter
* Main tank : 2750 Liter

B.Lokasi DC MDO CENTRUM
Air Conditioner Temperature :
* R. Data Center
PAC 1 (Standby) | PAC 2 (Working) 23°C
* R. Rectifier
AC B (Working) | AC B (Standby) 21,6°C

C. Lokasi CLS MANADO-MINAHASA
1. Air Conditioner Temperature :
* R. Co,Location
PAC 2 & 3 (Working) | PAC 1 & 4 (Standby) 21°C
* R. Rectifier A
SPLIT AC A (Working) | SPLIT AC B (Working) 24°C
* R. Rectifier B
SPLIT AC A (Working) | SPLIT AC B (Standby) 19°C
* R.NMS
SPLIT AC (Working) 22°C
2. BBM GENSET
* Daily tank : Genset Main : 410 Liter
* Daily tank : Genset Backup : 355 Liter
* Main tank : 7.500 Liter

===========================
BMH SEA-US : 🆗 (BIR).
BMH BIFROST : 🆗 (BIR).

SEA-US :
* Line 1 : 🆗 tanpa aktivitas pihak ke-3.
* Line 2 : 🆗 tanpa aktivitas pihak ke-3.

IGG :
* Line 1 : 🆗 tanpa aktivitas pihak ke-3.
* Line 2 : 🆗 tanpa aktivitas pihak ke-3.

OSP Telin :
* Seg 1 : 🆗 tanpa aktivitas pihak ke-3
* Seg 2 : 🆗 tanpa aktivitas pihak ke-3
* Seg 3 : 🆗 tanpa aktivitas pihak ke-3

===========================
NIT - Manado On Duty
1. Andi Pratama
2. Bagus Wirawan
3. Citra Lestari
4. Damar Panjaitan
5. Eko Saputra
6. Fitri Handayani
7. Gilang Ramadhan
8. Hendra Kurniawan

===========================
Patroli On Duty
1. Indra Maulana
2. Joko Susilo
3. Kurnia Sari
4. Lukman Hakim


===========================
Kesimpulan:
* Pengecekan perangkat dan alpro pagi ini mancarli, serta patroli jalur OSP SEA-US, IGG, BIFROST & OSP Telin masih dalam pengawalan dan masih terkendali.

Terima kasih🙏🏻`;
