import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outDir = path.join(__dirname, 'out');
const screenshotsDir = path.join(__dirname, 'screenshots');

if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
}

const server = http.createServer((req, res) => {
    let filePath = path.join(outDir, req.url === '/' ? 'dashboard/index.html' : req.url);
    console.log('Server request:', req.url, '->', filePath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {

        const ext = path.extname(filePath);
        let contentType = 'text/html';
        if (ext === '.css') contentType = 'text/css';
        if (ext === '.js') contentType = 'application/javascript';
        if (ext === '.json') contentType = 'application/json';
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(fs.readFileSync(filePath));
    } else {
        res.writeHead(404);
        res.end('Not found: ' + req.url);
    }
});

server.listen(3333, async () => {
    console.log('Server running on port 3333');
    try {
        const browser = await chromium.launch({ headless: true });
        const context = await browser.newContext({
            viewport: { width: 1440, height: 900 }
        });
        const page = await context.newPage();

        // 1. Full Leaderboard
        await page.goto('http://127.0.0.1:3333/dashboard/index.html', { waitUntil: 'networkidle' });
        await page.waitForSelector('#pretoken-tbody tr');
        await page.screenshot({ path: path.join(screenshotsDir, 'leaderboard.png') });
        console.log('Saved leaderboard.png');

        // 2. Detail View of Rank 1 (Steakhouse Financial)
        await page.click('#pretoken-tbody tr:first-child');
        await page.waitForSelector('#detail-modal:not(.hidden)');
        await page.screenshot({ path: path.join(screenshotsDir, 'detail_rank1.png') });
        console.log('Saved detail_rank1.png');

        // 3. FARM Filter View
        await page.click('.close-btn');
        await page.waitForSelector('#detail-modal', { state: 'hidden' });
        await page.selectOption('#filter-tier', 'FARM');
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(screenshotsDir, 'farm_filter.png') });
        console.log('Saved farm_filter.png');

        await browser.close();
        console.log('All screenshots retaken successfully.');
    } catch (err) {
        console.error('Error taking screenshots:', err);
    } finally {
        server.close();
    }
});
