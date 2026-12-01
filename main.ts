import * as fs from 'fs';
import * as path from 'path';
import { buildDossier } from './vendor/makefun-board.ts';

interface Protocol {
    slug: string;
    name: string;
    category: string;
    chains: string[];
    tvl_usd: number;
    change_7d: number | null;
    mcap_usd: number | null;
    listed_at: string | null;
    gecko_id: string | null;
    symbol: string | null;
}

interface Snapshot {
    as_of: string;
    protocols: Protocol[];
    watchlist: string[];
}

function ln(x: number) { return Math.log(x); }

function solveRegression(data: { x: number, y: number }[]) {
    const n = data.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    for (const p of data) {
        sumX += p.x;
        sumY += p.y;
        sumXY += p.x * p.y;
        sumXX += p.x * p.x;
    }
    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    const yMean = sumY / n;
    let ssTot = 0, ssRes = 0;
    for (const p of data) {
        const yPred = intercept + slope * p.x;
        ssTot += Math.pow(p.y - yMean, 2);
        ssRes += Math.pow(p.y - yPred, 2);
    }
    const rSquared = 1 - (ssRes / ssTot);
    const stdDev = Math.sqrt(ssRes / (n - 2));

    let looSSRes = 0;
    for (let i = 0; i < n; i++) {
        const train = data.filter((_, idx) => idx !== i);
        const test = data[i];
        if (!test) continue;
        const nT = train.length;
        let sXT = 0, sYT = 0, sXYT = 0, sXXT = 0;
        for (const p of train) {
            sXT += p.x; sYT += p.y; sXYT += p.x * p.y; sXXT += p.x * p.x;
        }
        const slopeT = (nT * sXYT - sXT * sYT) / (nT * sXXT - sXT * sXT);
        const interceptT = (sYT - slopeT * sXT) / nT;
        const yPredT = interceptT + slopeT * test.x;
        looSSRes += Math.pow(test.y - yPredT, 2);
    }
    const looRSquared = 1 - (looSSRes / ssTot);

    return { slope, intercept, rSquared, stdDev, looRSquared, n };
}

function main() {
    let inputPath = '/input';
    let outputPath = process.env.MAKEFUN_OUTPUT_DIR || '/output';

    const args = process.argv.slice(2);
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--input' && i + 1 < args.length) {
            inputPath = args[i + 1];
            i++;
        } else if (args[i] === '--output' && i + 1 < args.length) {
            outputPath = args[i + 1];
            i++;
        }
    }

    const snapshotFile = fs.statSync(inputPath).isDirectory() 
        ? path.join(inputPath, 'snapshot.json') 
        : inputPath;
    
    const snapshot: Snapshot = JSON.parse(fs.readFileSync(snapshotFile, 'utf8'));
    const asOfDate = new Date(snapshot.as_of);

    // 1. Regression
    const regressionData = snapshot.protocols
        .filter(p => p.mcap_usd !== null && p.tvl_usd > 0)
        .map(p => ({ x: ln(p.tvl_usd), y: ln(p.mcap_usd as number) }))
        .filter(p => {
            const ratio = Math.exp(p.y) / Math.exp(p.x);
            return ratio >= 0.005 && ratio <= 20;
        });

    const reg = solveRegression(regressionData);

    // 2. Ranking and Valuations
    const watchlistSet = new Set(snapshot.watchlist);

    function isExcluded(p: Protocol) {
        if (watchlistSet.has(p.slug)) return false;

        const cat = p.category ? p.category.toLowerCase() : '';
        if (cat.includes('bridge') || 
            cat.includes('liquid staking') || 
            cat.includes('restaking') || 
            cat === 'cex') return true;
        
        const name = p.name.toLowerCase();
        if (name.includes('wrapped') || name.includes('staked')) return true;
        if (/\s[vV][0-9]/.test(p.name)) return true;
        
        const exchangePrefixes = ['Uniswap', 'SushiSwap', 'Pancakeswap', 'Curve', 'Balancer', 'Trader Joe', 'Quickswap', 'ApeSwap', 'Spookyswap', 'Velodrome', 'Aerodrome', 'Orca', 'Raydium', 'Jupiter', 'Vertex', 'Hyperliquid', 'GMX', 'dYdX', 'Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
        for (const prefix of exchangePrefixes) {
            if (p.name.startsWith(prefix + ' ')) return true;
        }
        
        return false;
    }

    const preTokenProtocols = snapshot.protocols.filter(p => 
        p.mcap_usd === null && 
        p.symbol === null && 
        p.gecko_id === null && 
        !isExcluded(p)
    );
    const liveProtocols = snapshot.protocols.filter(p => 
        p.mcap_usd !== null || 
        p.symbol !== null || 
        p.gecko_id !== null
    );

    const allPreToken = preTokenProtocols.map(p => {
        const logTvl = ln(p.tvl_usd);
        const estLogMcap = reg.intercept + reg.slope * logTvl;
        const estimate = Math.exp(estLogMcap);
        
        const change7d = (p.change_7d || 0) / 100;
        let growth = 1 + 0.5 * change7d;
        growth = Math.max(0.4, Math.min(2.2, growth)); 

        const listedAt = p.listed_at ? new Date(p.listed_at) : asOfDate;
        const ageDays = Math.max(0, (asOfDate.getTime() - listedAt.getTime()) / (1000 * 60 * 60 * 24));
        const maturity = Math.min(1.0, 0.6 + 0.4 * (ageDays / 1095));

        const valuation = estimate * growth * maturity;
        
        let tier = 'WATCH';
        if (p.tvl_usd >= 50000000) tier = 'FARM';
        else if (p.tvl_usd >= 10000000) tier = 'MARGINAL';

        return {
            ...p,
            implied_value_usd: Math.round(valuation),
            estimate,
            growth,
            maturity,
            tier,
            age_days: Math.round(ageDays),
            is_watchlist: watchlistSet.has(p.slug)
        };
    });

    allPreToken.sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug));

    const watchlistProtocols = allPreToken.filter(p => p.is_watchlist);
    const others = allPreToken.filter(p => !p.is_watchlist);

    const finalSelection = [...watchlistProtocols, ...others.slice(0, 198 - watchlistProtocols.length)];
    finalSelection.sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug));

    const finalRows = finalSelection.slice(0, 198).map((p, idx) => ({
        ...p,
        rank: idx + 1,
        farm_steps: generateFarmSteps(p),
        token_status: 'pre-token',
        implied_low_usd: Math.round(p.estimate * 0.31 * p.growth * p.maturity),
        implied_high_usd: Math.round(p.estimate * 3.24 * p.growth * p.maturity),
        verdict: `A ${p.tier} opportunity in ${p.category || 'DeFi'}.`,
        model: `ln(mcap) = ${reg.intercept.toFixed(4)} + ${reg.slope.toFixed(4)} * ln(tvl)`
    }));

    if (!fs.existsSync(outputPath)) fs.mkdirSync(outputPath, { recursive: true });

    // board.json
    fs.writeFileSync(path.join(outputPath, 'board.json'), JSON.stringify({ rows: finalRows }, null, 2));

    // data.js
    const boardData = {
        as_of: snapshot.as_of,
        regression: {
            formula: `ln(mcap) = ${reg.intercept.toFixed(4)} + ${reg.slope.toFixed(4)} * ln(tvl)`,
            rSquared: reg.rSquared,
            looRSquared: reg.looRSquared,
            stdDev: reg.stdDev,
            intercept: reg.intercept,
            slope: reg.slope
        },
        rows: finalRows,
        live: liveProtocols.sort((a, b) => (b.mcap_usd || 0) - (a.mcap_usd || 0))
    };
    fs.writeFileSync(path.join(outputPath, 'data.js'), `var boardData = ${JSON.stringify(boardData, null, 2)};`);

    // Copy dashboard/ and screenshots/
    copyDir('dashboard', path.join(outputPath, 'dashboard'));
    copyDir('screenshots', path.join(outputPath, 'screenshots'));

    // dossier.json
    const dossierBytes = buildDossier(outputPath, { text_max_bytes: 65536 });
    fs.writeFileSync(path.join(outputPath, 'dossier.json'), dossierBytes);

    console.log(`Radar generated in ${outputPath}`);
}

function generateFarmSteps(p: any) {
    const baseFunds = p.tier === 'FARM' ? 250 : (p.tier === 'MARGINAL' ? 150 : 50);
    const gasEst = p.tvl_usd > 1e8 ? 50 : 20;
    const holdDays = p.maturity < 0.8 ? 60 : 30;
    
    return [
        `Deposit at least $${baseFunds} into the ${p.name} protocol primary pool to establish initial liquidity position.`,
        `Maintain the liquidity position for a minimum of ${holdDays} days to qualify for long-term user incentives.`,
        `Execute 5 or more token swaps within the protocol to generate measurable transaction volume (estimated gas cost $${gasEst}).`,
        `Bridge additional assets using the ${p.chains[0] || 'mainnet'} native bridge to increase protocol-level interaction surface.`,
        `Monitor and participate in governance snapshot voting to establish an active participant profile for future rewards.`,
        `Complete all necessary social verification and identity steps provided by the protocol to secure your reward tier.`
    ];
}

function copyDir(src: string, dest: string) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    for (const e of fs.readdirSync(src, { withFileTypes: true })) {
        const s = path.join(src, e.name);
        const d = path.join(dest, e.name);
        if (e.isDirectory()) copyDir(s, d);
        else fs.copyFileSync(s, d);
    }
}

main();
