const express = require('express');
const path = require('path');
const ratesData = require('./rates.json');

const app = express();
const PORT = 3000;
const MAX_AMOUNT = 1e12;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Політика безпеки контенту (CSP) для клієнтської частини
// 'unsafe-eval' потрібен для компіляції рядкових шаблонів (template:) у збірці Vue 3
const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    "script-src 'self' https://unpkg.com 'unsafe-eval'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'"
].join('; ');

app.disable('x-powered-by');

// Додавання заголовків безпеки до всіх відповідей
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    next();
});

// Роздача статичних файлів виключно з ізольованої директорії public/
app.use(express.static(PUBLIC_DIR));

// Повернення локальних курсів або обчислення суми з повною валідацією query-параметрів
app.get('/api/rates', (req, res) => {
    const { from, to, amount } = req.query;

    if (from === undefined && to === undefined && amount === undefined) {
        return res.json(ratesData);
    }

    if (typeof from !== 'string' || typeof to !== 'string') {
        return res.status(400).json({ error: 'Вкажіть обидва параметри: from і to' });
    }

    const fromCode = from.trim().toUpperCase();
    const toCode = to.trim().toUpperCase();

    if (!fromCode || !toCode) {
        return res.status(400).json({ error: 'Параметри from і to не можуть бути порожніми' });
    }

    const hasFrom = Object.prototype.hasOwnProperty.call(ratesData.rates, fromCode);
    const hasTo = Object.prototype.hasOwnProperty.call(ratesData.rates, toCode);

    if (!hasFrom || !hasTo) {
        return res.status(404).json({ error: 'Невідомий код валюти' });
    }

    const fromRate = ratesData.rates[fromCode];
    const toRate = ratesData.rates[toCode];

    if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
        return res.status(500).json({ error: 'Некоректні курси валют на сервері' });
    }

    let numAmount = 1;
    if (amount !== undefined) {
        if (typeof amount !== 'string') {
            return res.status(400).json({ error: 'Параметр amount має бути переданий одним значенням' });
        }

        const trimmedAmount = amount.trim();
        if (trimmedAmount === '') {
            return res.status(400).json({ error: 'Параметр amount не може бути порожнім' });
        }

        numAmount = Number(trimmedAmount);
        if (!Number.isFinite(numAmount)) {
            return res.status(400).json({ error: 'Сума має бути скінченним числом' });
        }

        if (numAmount <= 0) {
            return res.status(400).json({ error: 'Сума має бути додатнім числом (більше 0)' });
        }

        if (numAmount > MAX_AMOUNT) {
            return res.status(400).json({ error: `Сума не може перевищувати максимально допустиме значення (${MAX_AMOUNT})` });
        }
    }

    const rawResult = (numAmount / fromRate) * toRate;
    if (!Number.isFinite(rawResult)) {
        return res.status(400).json({ error: 'Неможливо коректно обчислити результат для заданої суми' });
    }

    const result = Number(rawResult.toFixed(2));
    if (!Number.isFinite(result)) {
        return res.status(400).json({ error: 'Результат обчислення виходить за межі скінченних чисел' });
    }

    res.json({
        from: fromCode,
        to: toCode,
        amount: numAmount,
        result
    });
});

// Обробка неіснуючих API-маршрутів
app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Ендпоінт не знайдено' });
});

app.listen(PORT, () => {
    console.log(`Сервер запущено на http://localhost:${PORT}`);
});
