/**
 * MANAJEMEN RENOVASI RUMAH v2.5
 * Fitur: Dashboard Ringkasan, Auto-Format, & Estimasi Berjalan
 */

let projects = JSON.parse(localStorage.getItem('renov_projects')) || [];
let expenses = JSON.parse(localStorage.getItem('renov_expenses')) || [];
let activeProjectId = null;

// --- Helpers ---
const formatIDR = (num) => {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0
    }).format(num);
};

const formatInputCurrency = (e) => {
    let value = e.target.value.replace(/\D/g, "");
    if (value === "") { e.target.value = ""; return; }
    // Batasi input maksimal 1 Miliar untuk keamanan UI
    if (parseInt(value) > 1000000000) value = "1000000000";
    e.target.value = new Intl.NumberFormat('id-ID').format(value);
};

const getRawValue = (id) => {
    const val = document.getElementById(id).value;
    return parseFloat(val.replace(/\./g, "")) || 0;
};

// --- Core Logic ---

const saveData = () => {
    localStorage.setItem('renov_projects', JSON.stringify(projects));
    localStorage.setItem('renov_expenses', JSON.stringify(expenses));
    updateDashboard();
};

const updateDashboard = () => {
    const totalBudget = projects.reduce((sum, p) => sum + p.budget, 0);
    const totalSpent = expenses.reduce((sum, e) => sum + e.amount, 0);
    const totalBalance = totalBudget - totalSpent;

    document.getElementById('renov-total-budget').innerText = formatIDR(totalBudget);
    document.getElementById('renov-total-spent').innerText = formatIDR(totalSpent);
    document.getElementById('renov-total-balance').innerText = formatIDR(totalBalance);

    // Global Progress
    const globalProgress = totalBudget > 0 ? Math.min((totalSpent / totalBudget) * 100, 100) : 0;
    document.getElementById('renov-global-progress-text').innerText = `${globalProgress.toFixed(1)}%`;
    document.getElementById('renov-global-progress-bar').style.width = `${globalProgress}%`;

    calculateMonthlyEstimateBasedOnCurrentTrend();
};

const calculateMonthlyEstimateBasedOnCurrentTrend = () => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    // Filter pengeluaran bulan ini
    const monthExpenses = expenses.filter(e => {
        const d = new Date(e.date);
        return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    });

    if (monthExpenses.length === 0) {
        document.getElementById('renov-monthly-est').innerText = formatIDR(0);
        return;
    }

    const totalMonthSpent = monthExpenses.reduce((sum, e) => sum + e.amount, 0);
    const dayOfMonth = now.getDate();
    const dailyAvg = totalMonthSpent / dayOfMonth;
    
    // Estimasi sebulan (proyeksi ke 30 hari)
    const estimate = dailyAvg * 30;
    document.getElementById('renov-monthly-est').innerText = formatIDR(estimate);
};

// --- Project ---

window.addProject = () => {
    const name = document.getElementById('projName').value;
    const budget = getRawValue('projBudget');
    if (!name || budget <= 0) return alert('Input tidak valid!');

    projects.push({
        id: 'proj_' + Date.now(),
        name: name,
        budget: budget
    });

    document.getElementById('projName').value = '';
    document.getElementById('projBudget').value = '';
    saveData();
    renderProjectList();
};

window.deleteProject = () => {
    if (!activeProjectId || !confirm('Hapus proyek?')) return;
    projects = projects.filter(p => p.id !== activeProjectId);
    expenses = expenses.filter(e => e.projectId !== activeProjectId);
    activeProjectId = null;
    saveData();
    renderProjectList();
    showProjectDetails(null);
};

const renderProjectList = () => {
    const listContainer = document.getElementById('projectList');
    listContainer.innerHTML = '';
    projects.forEach(p => {
        const projExp = expenses.filter(e => e.projectId === p.id);
        const spent = projExp.reduce((sum, e) => sum + e.amount, 0);
        const progress = Math.min((spent / p.budget) * 100, 100).toFixed(0);
        
        const card = document.createElement('div');
        card.className = `p-4 rounded-2xl border-2 cursor-pointer transition-all ${activeProjectId === p.id ? 'border-brand bg-brand/5' : 'border-gray-50 bg-gray-50/50'}`;
        card.onclick = () => showProjectDetails(p.id);
        card.innerHTML = `
            <div class="flex justify-between mb-2">
                <span class="font-bold text-xs">${p.name}</span>
                <span class="text-[10px] font-black text-brand">${progress}%</span>
            </div>
            <div class="w-full bg-gray-200 h-1 rounded-full overflow-hidden">
                <div class="bg-brand h-full" style="width: ${progress}%"></div>
            </div>
        `;
        listContainer.appendChild(card);
    });
};

// --- Expenses ---

window.showProjectDetails = (id) => {
    activeProjectId = id;
    renderProjectList();
    const section = document.getElementById('expenseSection');
    const noProject = document.getElementById('noActiveProject');
    if (!id) {
        section.classList.add('hidden');
        noProject.classList.remove('hidden');
        return;
    }
    section.classList.remove('hidden');
    noProject.classList.add('hidden');
    updateExpenseTable();
};

const updateExpenseTable = () => {
    const project = projects.find(p => p.id === activeProjectId);
    const projExp = expenses.filter(e => e.projectId === activeProjectId).sort((a,b) => new Date(b.date) - new Date(a.date));
    const spent = projExp.reduce((sum, e) => sum + e.amount, 0);
    const progress = ((spent / project.budget) * 100).toFixed(1);

    document.getElementById('activeProjectName').innerText = project.name;
    document.getElementById('activeProjectStats').innerHTML = `
        <span class="bg-gray-100 px-3 py-1 rounded-lg">Budget: ${formatIDR(project.budget)}</span>
        <span class="bg-rose-50 text-rose-600 px-3 py-1 rounded-lg">Terpakai: ${formatIDR(spent)}</span>
    `;
    document.getElementById('activeProjectProgress').innerText = `${progress}% Selesai`;

    const tbody = document.getElementById('expenseTableBody');
    tbody.innerHTML = '';
    document.getElementById('emptyExpenseState').classList.toggle('hidden', projExp.length > 0);

    projExp.forEach(e => {
        const tr = document.createElement('tr');
        tr.className = "border-b border-gray-50 group hover:bg-gray-50";
        tr.innerHTML = `
            <td class="py-3 pl-4 text-[10px] text-gray-400 font-bold">${e.date}</td>
            <td class="py-3">
                <div class="flex flex-col">
                    <span class="font-bold text-gray-700 text-sm">${e.description}</span>
                    <span class="text-[9px] text-brand font-black uppercase">${e.category}</span>
                </div>
            </td>
            <td class="py-3 text-right font-black text-gray-800 pr-4">${formatIDR(e.amount)}</td>
            <td class="py-3 text-right pr-4">
                <button onclick="deleteExpense('${e.id}')" class="text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity">✕</button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    // Tambahkan Baris Total (Gaya Perhitungan Manual)
    if (projExp.length > 0) {
        const totalTr = document.createElement('tr');
        totalTr.innerHTML = `
            <td colspan="2" class="py-4 text-right">
                <div class="text-[10px] font-black text-gray-300 tracking-widest uppercase">Sub-Total Pengeluaran</div>
                <div class="text-gray-200 font-mono">----------------------------------</div>
            </td>
            <td class="py-4 text-right pr-4">
                <div class="text-[10px] font-black text-brand mb-1">+</div>
                <div class="text-lg font-black text-brand">${formatIDR(spent)}</div>
            </td>
            <td></td>
        `;
        tbody.appendChild(totalTr);
    }
};

window.addExpense = () => {
    const date = document.getElementById('expDate').value;
    const category = document.getElementById('expCategory').value;
    const desc = document.getElementById('expDesc').value;
    const amount = getRawValue('expAmount');

    if (!date || !desc || amount <= 0) return alert('Data tidak lengkap!');

    expenses.push({
        id: 'exp_' + Date.now(),
        projectId: activeProjectId,
        date: date,
        category: category,
        description: desc,
        amount: amount
    });

    document.getElementById('expDesc').value = '';
    document.getElementById('expAmount').value = '';
    saveData();
    updateExpenseTable();

    // Notifikasi & Opsi Kirim WA
    if(confirm('Data pengeluaran berhasil disimpan! Ingin kirim laporan progress terbaru ke WhatsApp?')) {
        sendWhatsAppReport();
    }
};

window.sendWhatsAppReport = () => {
    if (!activeProjectId) return;
    const project = projects.find(p => p.id === activeProjectId);
    const projExp = expenses.filter(e => e.projectId === activeProjectId)
                          .sort((a, b) => new Date(b.date) - new Date(a.date));
    
    if (projExp.length === 0) {
        alert('Belum ada data pengeluaran untuk proyek ini.');
        return;
    }

    const latest = projExp[0]; // Ambil pengeluaran terbaru
    const spent = projExp.reduce((sum, e) => sum + e.amount, 0);
    const balance = project.budget - spent;
    const progress = ((spent / project.budget) * 100).toFixed(1);
    
    // Estimasi Bulanan Proyek Ini
    const now = new Date();
    const dayOfMonth = now.getDate();
    const dailyAvg = spent / dayOfMonth;
    const estimate = dailyAvg * 30;

    // Susun Rincian Pengeluaran
    let rincianTeks = "";
    projExp.forEach((e, index) => {
        rincianTeks += `${index + 1}. ${e.date} | ${e.description}: *${formatIDR(e.amount)}*\n`;
    });

    const phoneNumber = "6282124515302";
    const message = 
`*LAPORAN PROGRESS RENOVASI*
--------------------------------------------

*INFO PROYEK*
Proyek: *${project.name.toUpperCase()}*
Status: *${progress}% Selesai*

*RINCIAN PENGELUARAN:*
${rincianTeks}
--------------------------------------------
*TOTAL TERPAKAI:* *${formatIDR(spent)}*
*SISA ANGGARAN:* *${formatIDR(balance)}*
--------------------------------------------

*ESTIMASI BULANAN*
Proyeksi (30 hari): *${formatIDR(estimate)}*

--------------------------------------------
_Laporan otomatis: Sistem Manajemen Rumah_
--------------------------------------------`;
    const encodedMessage = encodeURIComponent(message);
    window.open(`https://wa.me/${phoneNumber}?text=${encodedMessage}`, '_blank');
};

window.deleteExpense = (id) => {
    expenses = expenses.filter(e => e.id !== id);
    saveData();
    updateExpenseTable();
};

// --- Exports ---
window.exportRenovExcel = () => {
    if (!activeProjectId) return;
    const project = projects.find(p => p.id === activeProjectId);
    const projExp = expenses.filter(e => e.projectId === activeProjectId).sort((a,b) => new Date(a.date) - new Date(a.date));
    const spent = projExp.reduce((sum, e) => sum + e.amount, 0);
    const balance = project.budget - spent;

    // 1. Siapkan Data untuk Header & Info Proyek
    const exportData = [
        ["LAPORAN MANAJEMEN RENOVASI RUMAH"],
        ["--------------------------------------------"],
        ["Nama Proyek", project.name.toUpperCase()],
        ["Total Budget", project.budget],
        ["Tanggal Cetak", new Date().toLocaleDateString('id-ID')],
        [""], // Spacer
        ["NO", "TANGGAL", "KATEGORI", "KEPERLUAN", "NOMINAL"]
    ];

    // 2. Masukkan Rincian Pengeluaran
    projExp.forEach((e, index) => {
        exportData.push([
            index + 1,
            e.date,
            e.category,
            e.description,
            e.amount
        ]);
    });

    // 3. Tambahkan Ringkasan di Akhir
    exportData.push([""]);
    exportData.push(["", "", "", "TOTAL TERPAKAI", spent]);
    exportData.push(["", "", "", "SISA ANGGARAN", balance]);

    const ws = XLSX.utils.aoa_to_sheet(exportData);
    
    // Atur Lebar Kolom (Opsional tapi membantu profesionalisme)
    ws['!cols'] = [
        { wch: 5 },  // NO
        { wch: 15 }, // TANGGAL
        { wch: 15 }, // KATEGORI
        { wch: 40 }, // KEPERLUAN
        { wch: 20 }  // NOMINAL
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Laporan Renovasi");
    XLSX.writeFile(wb, `Laporan_Renovasi_${project.name.replace(/\s+/g, '_')}.xlsx`);
};

window.preparePrint = () => {
    if (!activeProjectId) return;
    const project = projects.find(p => p.id === activeProjectId);
    const projExp = expenses.filter(e => e.projectId === activeProjectId).sort((a,b) => new Date(a.date) - new Date(b.date));
    const spent = projExp.reduce((sum, e) => sum + e.amount, 0);
    const reportId = `REP-${Math.floor(1000 + Math.random() * 9000)}-${new Date().getFullYear()}`;
    
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    // 1. CORPORATE HEADER & LOGO
    doc.setFillColor(30, 30, 30);
    doc.rect(14, 10, 40, 15, 'F'); // Kotak Logo Hitam
    doc.setTextColor(255, 255, 255);
    doc.setFont("times", "bold");
    doc.setFontSize(14);
    doc.text("EDIS", 18, 20);
    
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);
    doc.text("EDISUYITNO FINANCIAL SERVICES", 58, 16);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text("Audit & Financial Management Division", 58, 21);
    doc.text("Contact: report@edisuyitno.com | Internal Use Only", 58, 25);
    
    doc.setDrawColor(0);
    doc.setLineWidth(1);
    doc.line(14, 30, 196, 30); // Main Divider
    doc.setLineWidth(0.2);
    doc.line(14, 32, 196, 32); // Sub Divider

    // 2. REPORT METADATA
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("LAPORAN AUDIT RENOVASI", 14, 45);
    
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100);
    doc.text(`ID Laporan : ${reportId}`, 150, 40);
    doc.text(`Tanggal    : ${new Date().toLocaleDateString('id-ID')}`, 150, 45);
    doc.setTextColor(0, 150, 0);
    doc.text("STATUS: TERVERIFIKASI", 150, 50);

    // 3. PROJECT SUMMARY BOX
    doc.setTextColor(0);
    doc.setFillColor(245, 247, 250);
    doc.rect(14, 55, 182, 35, 'F');
    doc.setDrawColor(200);
    doc.rect(14, 55, 182, 35, 'S');
    doc.setFont("helvetica", "bold");
    doc.text("SUMMARY DATA PROYEK", 18, 62);
    
    doc.setFont("helvetica", "normal");
    doc.text("Nama Proyek", 18, 70);
    doc.text(`: ${project.name.toUpperCase()}`, 50, 70);
    doc.text("Total Anggaran", 18, 76);
    doc.text(`: ${formatIDR(project.budget)}`, 50, 76);
    doc.text("Total Pengeluaran", 18, 82);
    doc.text(`: ${formatIDR(spent)}`, 50, 82);
    doc.setFont("helvetica", "bold");
    doc.text("Sisa Saldo", 115, 82);
    doc.text(`: ${formatIDR(project.budget - spent)}`, 140, 82);

    // 4. TRANSACTION TABLE
    const tableData = projExp.map((e, index) => [
        index + 1,
        e.date,
        e.category.toUpperCase(),
        e.description,
        formatIDR(e.amount)
    ]);

    doc.autoTable({
        startY: 95,
        head: [['NO', 'TANGGAL', 'KATEGORI', 'DESKRIPSI TRANSAKSI', 'NOMINAL (RP)']],
        body: tableData,
        foot: [['', '', '', 'TOTAL PENGELUARAN TERVERIFIKASI', formatIDR(spent)]],
        theme: 'grid',
        headStyles: { 
            fillColor: [30, 30, 30], 
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            halign: 'center'
        },
        footStyles: {
            fillColor: [240, 240, 240],
            textColor: [0, 0, 0],
            fontStyle: 'bold',
            halign: 'right'
        },
        styles: { 
            fontSize: 8, 
            font: 'helvetica',
            cellPadding: 3 
        },
        columnStyles: {
            0: { halign: 'center', cellWidth: 10 },
            1: { halign: 'center', cellWidth: 25 },
            2: { halign: 'center', cellWidth: 25 },
            4: { halign: 'right', cellWidth: 40 }
        }
    });

    // 5. SIGNATURE SECTION
    const finalY = doc.lastAutoTable.finalY + 20;
    if (finalY < 250) {
        doc.setFontSize(9);
        doc.text("Disiapkan oleh,", 14, finalY);
        doc.text("Pemeriksa Keuangan", 14, finalY + 5);
        doc.line(14, finalY + 25, 60, finalY + 25);
        doc.text("( Divisi Internal )", 14, finalY + 30);

        doc.text("Disetujui oleh,", 140, finalY);
        doc.text("Manajer Operasional", 140, finalY + 5);
        doc.line(140, finalY + 25, 186, finalY + 25);
        doc.text("( EDISUYITNO )", 140, finalY + 30);
    }

    // 6. FOOTER
    const pageCount = doc.internal.getNumberOfPages();
    for(let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(150);
        doc.text(`Edisuyitno Financial Services - Confidential Report - ${reportId}`, 14, 285);
        doc.text(`Halaman ${i} dari ${pageCount}`, 170, 285);
    }

    doc.save(`${reportId}_Laporan_Renovasi.pdf`);
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    // Paksa Data Dummy jika data masih kosong (untuk memenuhi permintaan user)
    if (expenses.length === 0) {
        // Jika tidak ada proyek, buatkan satu
        if (projects.length === 0) {
            projects.push({
                id: 'proj_dummy_123',
                name: "Renovasi Rumah Utama",
                budget: 35000000
            });
        }
        
        const targetProjId = projects[0].id;
        // Tambahkan pengeluaran total 10.5 Juta (30% dari 35 Juta)
        expenses = [
            { id: 'e1', projectId: targetProjId, date: '2026-04-20', category: 'Material', description: 'Semen Gresik (50 Sak)', amount: 3500000 },
            { id: 'e2', projectId: targetProjId, date: '2026-04-22', category: 'Tukang', description: 'Upah Tukang & Kenek (Minggu 1)', amount: 2000000 },
            { id: 'e3', projectId: targetProjId, date: '2026-04-25', category: 'Material', description: 'Pasir Cor (1 Truk Colt)', amount: 1800000 },
            { id: 'e4', projectId: targetProjId, date: '2026-04-28', category: 'Material', description: 'Besi Beton 10mm (20 Batang)', amount: 3200000 }
        ];
        saveData();
    }

    updateDashboard();
    renderProjectList();
    
    // Aktifkan proyek pertama otomatis
    if (projects.length > 0) showProjectDetails(projects[0].id);
    
    const today = new Date().toISOString().split('T')[0];
    if (document.getElementById('expDate')) document.getElementById('expDate').value = today;
    document.querySelectorAll('.currency-input').forEach(input => {
        input.addEventListener('input', formatInputCurrency);
    });
});
