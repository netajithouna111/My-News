import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyNewsItem,
  normalizeFeedItems,
  sanitizeExternalUrl,
  stripHtmlTags,
} from './rssSanitizer';

test('stripHtmlTags removes tags, CDATA, and decodes entities safely', () => {
  const dirty = '<![CDATA[<p>Gold &amp; <strong>Bitcoin</strong> rally after CPI &#39;miss&#39;</p>]]>';
  assert.equal(stripHtmlTags(dirty), "Gold & Bitcoin rally after CPI 'miss'");
});

test('sanitizeExternalUrl rejects javascript: URLs and preserves https URLs', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '#');
  assert.equal(sanitizeExternalUrl('https://www.coindesk.com/markets/test'), 'https://www.coindesk.com/markets/test');
});

test('classifyNewsItem routes Gold, BTC, and Macro headlines properly', () => {
  const gold = classifyNewsItem('XAU/USD surges as bullion safe haven demand rises', 'Spot gold climbs', 'MACRO');
  assert.equal(gold.asset, 'GOLD');
  assert.equal(gold.sentimentHint, 'Bullish');

  const btc = classifyNewsItem('Bitcoin spot ETF inflows trigger BTC breakout', 'Crypto rallies', 'MACRO');
  assert.equal(btc.asset, 'BTC');
  assert.equal(btc.impactHint, 'High');
  assert.equal(btc.sentimentHint, 'Bullish');
});

test('normalizeFeedItems produces sanitized feed entries', () => {
  const items = normalizeFeedItems(
    [
      {
        title: '<b>FOMC Rate Decision</b> shakes Gold and Dollar',
        description: '<script>bad()</script>Powell commentary weighs on DXY',
        link: 'https://example.com/fomc',
        pubDate: '2026-12-02T12:00:00Z',
      },
    ],
    'MacroWire',
    'MACRO'
  );

  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'FOMC Rate Decision shakes Gold and Dollar');
  assert.equal(items[0].impactHint, 'Extreme');
  assert.equal(items[0].link, 'https://example.com/fomc');
});
