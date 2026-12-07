#!/usr/bin/env node
'use strict';

/**
 * Agent pencetak nomor antrean Buku Tamu.
 *
 * Tanpa dependensi npm (Node.js >= 18). Alur:
 *   1. Polling GET  {serverUrl}/api/printer/jobs/next  (Bearer token)
 *   2. Cetak struk ESC/POS ke printer thermal lokal
 *   3. Lapor     POST {serverUrl}/api/printer/jobs/{id}/ack
 *
 * Jenis printer (printer.type di config.json):
 *   network : TCP raw ke printer jaringan (host, port 9100)
 *   system  : printer terpasang di OS (name). macOS/Linux via `lp -o raw`,
 *             Windows via share printer `\\localhost\{name}`
 *   file    : tulis byte ESC/POS ke file (printer.path), untuk uji
 *   console : tampilkan struk sebagai teks, tanpa printer (default uji)
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

function loadConfig() {
    const file = process.env.AGENT_CONFIG || path.join(__dirname, 'config.json');

    if (!fs.existsSync(file)) {
        throw new Error(`File konfigurasi tidak ditemukan: ${file}. Salin config.example.json menjadi config.json.`);
    }

    const config = JSON.parse(fs.readFileSync(file, 'utf8'));

    if (!config.serverUrl || !config.token) {
        throw new Error('config.json harus berisi serverUrl dan token.');
    }

    config.serverUrl = String(config.serverUrl).replace(/\/+$/, '');
    config.pollIntervalMs = Number(config.pollIntervalMs) || 2000;
    config.printer = { type: 'console', paperWidth: 32, ...(config.printer || {}) };

    return config;
}

function ascii(text) {
    return String(text ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^\x20-\x7e]/g, '?');
}

function line(width, char = '-') {
    return char.repeat(width);
}

function wrap(text, width) {
    const words = ascii(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';

    for (const word of words) {
        if ((current + ' ' + word).trim().length > width) {
            if (current) lines.push(current);
            current = word;
        } else {
            current = (current + ' ' + word).trim();
        }
    }

    if (current) lines.push(current);

    return lines;
}

/** Susun struk menjadi daftar baris { text, align, size, bold } agar mudah diuji dan dipratinjau. */
function buildTicketLines(job, width) {
    const rows = [];
    const add = (text, options = {}) => rows.push({ text: ascii(text), align: 'center', size: 1, bold: false, ...options });

    wrap(job.institution, width).forEach((text) => add(text, { bold: true }));
    add(line(width));
    add('NOMOR ANTREAN');
    add(job.queue_label, { size: 3, bold: true });
    add(line(width));
    add('Pos / Tujuan');
    wrap(job.department, width).forEach((text) => add(text, { bold: true, size: 2 }));
    add('');
    add(
        job.waiting_ahead > 0
            ? `Antrean di depan Anda: ${job.waiting_ahead}`
            : 'Anda adalah antrean berikutnya',
    );
    add(job.printed_at);
    add('Mohon menunggu panggilan');
    add('di layar ruang tunggu.');

    return rows;
}

function toEscPos(rows) {
    const bytes = [ESC, 0x40]; // initialize
    const alignCode = { left: 0, center: 1, right: 2 };

    for (const row of rows) {
        const size = Math.max(1, Math.min(8, row.size)) - 1;

        bytes.push(ESC, 0x61, alignCode[row.align] ?? 1);
        bytes.push(ESC, 0x45, row.bold ? 1 : 0);
        bytes.push(GS, 0x21, (size << 4) | size);
        bytes.push(...Buffer.from(row.text, 'ascii'), LF);
    }

    bytes.push(GS, 0x21, 0x00, ESC, 0x45, 0x00);
    bytes.push(LF, LF, LF, LF);
    bytes.push(GS, 0x56, 0x42, 0x00); // feed + partial cut

    return Buffer.from(bytes);
}

function sendNetwork(data, printer) {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection({ host: printer.host, port: Number(printer.port) || 9100 });
        socket.setTimeout(8000);
        socket.on('timeout', () => socket.destroy(new Error('Koneksi printer timeout.')));
        socket.on('error', reject);
        socket.on('connect', () => socket.end(data, resolve));
    });
}

function runCommand(command, args, input) {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
        let stderr = '';
        child.stderr.on('data', (chunk) => (stderr += chunk));
        child.on('error', reject);
        child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(stderr.trim() || `${command} keluar dengan kode ${code}`))));
        if (input) child.stdin.end(input);
        else child.stdin.end();
    });
}

async function sendSystem(data, printer) {
    if (!printer.name) {
        throw new Error('printer.name wajib diisi untuk type "system".');
    }

    if (process.platform === 'win32') {
        const temp = path.join(os.tmpdir(), `antrean-${Date.now()}.bin`);
        fs.writeFileSync(temp, data);

        try {
            await runCommand('cmd.exe', ['/c', 'copy', '/b', temp, `\\\\localhost\\${printer.name}`]);
        } finally {
            fs.rmSync(temp, { force: true });
        }

        return;
    }

    await runCommand('lp', ['-d', printer.name, '-o', 'raw'], data);
}

async function printJob(job, config) {
    const { printer } = config;
    const rows = buildTicketLines(job, Number(printer.paperWidth) || 32);

    switch (printer.type) {
        case 'console':
            console.log('\n' + rows.map((row) => (row.align === 'center' ? row.text.padStart(Math.floor((32 + row.text.length) / 2)) : row.text)).join('\n') + '\n');
            return;
        case 'file':
            fs.writeFileSync(printer.path || 'antrean.bin', toEscPos(rows));
            return;
        case 'network':
            return sendNetwork(toEscPos(rows), printer);
        case 'system':
            return sendSystem(toEscPos(rows), printer);
        default:
            throw new Error(`printer.type tidak dikenal: ${printer.type}`);
    }
}

async function api(config, method, route, body) {
    const response = await fetch(`${config.serverUrl}/api/printer/${route}`, {
        method,
        headers: {
            Authorization: `Bearer ${config.token}`,
            Accept: 'application/json',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15000),
    });

    if (response.status === 204) return null;
    if (response.status === 401) throw new Error('Token ditolak server (401). Periksa token di config.json.');
    if (!response.ok) throw new Error(`Server membalas ${response.status}.`);

    return response.json();
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (message) => console.log(`[${new Date().toLocaleTimeString('id-ID')}] ${message}`);

async function main() {
    const config = loadConfig();

    if (process.argv.includes('--test')) {
        await printJob(
            {
                institution: 'Uji Cetak Buku Tamu',
                queue_label: 'UJI-001',
                department: 'Pos Contoh',
                waiting_ahead: 2,
                printed_at: new Date().toLocaleString('id-ID'),
            },
            config,
        );
        log('Uji cetak selesai.');
        return;
    }

    log(`Agent berjalan. Server: ${config.serverUrl}, printer: ${config.printer.type}`);

    let failures = 0;

    for (;;) {
        try {
            const job = await api(config, 'GET', 'jobs/next');
            failures = 0;

            if (!job) {
                await sleep(config.pollIntervalMs);
                continue;
            }

            log(`Mencetak ${job.queue_label} (job #${job.id})`);

            try {
                await printJob(job, config);
                await api(config, 'POST', `jobs/${job.id}/ack`, { status: 'printed' });
                log(`Selesai ${job.queue_label}`);
            } catch (error) {
                log(`Gagal mencetak: ${error.message}`);
                await api(config, 'POST', `jobs/${job.id}/ack`, { status: 'failed', error: String(error.message).slice(0, 500) }).catch(() => {});
                await sleep(config.pollIntervalMs);
            }
        } catch (error) {
            failures += 1;
            const delay = Math.min(30000, config.pollIntervalMs * 2 ** Math.min(failures, 4));
            log(`${error.message} Coba lagi dalam ${Math.round(delay / 1000)} detik.`);
            await sleep(delay);
        }
    }
}

if (require.main === module) {
    main().catch((error) => {
        console.error(error.message);
        process.exit(1);
    });
}

module.exports = { buildTicketLines, toEscPos, ascii };
