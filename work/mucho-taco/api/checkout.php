<?php
// Mucho Taco: turns the order built on this site into a Square checkout page.
// Prices and options are checked here against menu.json; the browser's numbers are never trusted.
// Square keys live OUTSIDE the website folder in vero_private/mucho_square.php (see README in that folder).
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function out(array $d, int $code = 200): void { http_response_code($code); echo json_encode($d); exit; }

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') out(['error' => 'method'], 405);

$cfgFile = getenv('MT_SQUARE_FILE') ?: dirname(__DIR__, 4) . '/vero_private/mucho_square.php';
$cfg = is_file($cfgFile) ? (require $cfgFile) : null;
if (!is_array($cfg) || empty($cfg['access_token']) || empty($cfg['location_id'])) out(['error' => 'not_configured'], 503);

// --- simple rate limit: 12 checkouts per 10 minutes per IP ---
$rl = sys_get_temp_dir() . '/mt_rl_' . md5($_SERVER['REMOTE_ADDR'] ?? 'x');
$hits = array_filter(is_file($rl) ? (array) json_decode((string) file_get_contents($rl), true) : [], fn($t) => $t > time() - 600);
if (count($hits) >= 12) out(['error' => 'slow_down'], 429);
$hits[] = time(); @file_put_contents($rl, json_encode(array_values($hits)));

$in = json_decode((string) file_get_contents('php://input', false, null, 0, 20000), true);
if (!is_array($in)) out(['error' => 'bad_request'], 400);
$name = trim(preg_replace('/\s+/', ' ', (string) ($in['name'] ?? '')));
$digits = preg_replace('/\D/', '', (string) ($in['phone'] ?? ''));
if (strlen($digits) === 10) $digits = '1' . $digits;
if (mb_strlen($name) < 2 || mb_strlen($name) > 60 || strlen($digits) !== 11 || $digits[0] !== '1') out(['error' => 'bad_contact'], 422);
$phone = '+' . $digits;

$menu = json_decode((string) file_get_contents(dirname(__DIR__) . '/assets/menu.json'), true);
$items = [];
foreach ($menu['items'] as $it) $items[$it['id']] = $it;

$lines = $in['lines'] ?? [];
if (!is_array($lines) || !$lines || count($lines) > 30) out(['error' => 'empty'], 422);
$clean = [];
foreach ($lines as $l) {
    $it = $items[$l['id'] ?? ''] ?? null;
    $qty = (int) ($l['qty'] ?? 0);
    if (!$it || $qty < 1 || $qty > 20) out(['error' => 'bad_item'], 422);
    $off = array_values(array_intersect($it['leaveOff'], is_array($l['off'] ?? null) ? $l['off'] : []));
    if (count($off) > $it['max']) out(['error' => 'too_many_options'], 422);
    $note = mb_substr(trim(preg_replace('/[\x00-\x1F]/u', ' ', (string) ($l['note'] ?? ''))), 0, 140);
    $clean[] = ['it' => $it, 'qty' => $qty, 'off' => $off, 'note' => $note];
}

function sq(array $cfg, string $method, string $path, ?array $body = null): array {
    $base = ($cfg['env'] ?? 'production') === 'sandbox' ? 'https://connect.squareupsandbox.com' : 'https://connect.squareup.com';
    $ch = curl_init($base . $path);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $cfg['access_token'], 'Content-Type: application/json', 'Square-Version: 2025-10-16'],
    ]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    $res = curl_exec($ch); $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    return [$code, is_string($res) ? (json_decode($res, true) ?: []) : []];
}

// --- Square catalog (items + "leave off" options), cached for 10 minutes ---
$cache = dirname($cfgFile) . '/mucho_catalog_cache.json';
$cat = is_file($cache) && filemtime($cache) > time() - 600 ? json_decode((string) file_get_contents($cache), true) : null;
if (!is_array($cat)) {
    $objs = []; $cursor = null; $guard = 0;
    do {
        [$code, $r] = sq($cfg, 'GET', '/v2/catalog/list?types=ITEM,MODIFIER_LIST' . ($cursor ? '&cursor=' . urlencode($cursor) : ''));
        if ($code !== 200) { $objs = null; break; }
        foreach ($r['objects'] ?? [] as $o) $objs[] = $o;
        $cursor = $r['cursor'] ?? null;
    } while ($cursor && ++$guard < 20);
    $cat = ['items' => [], 'mods' => []];
    foreach ($objs ?? [] as $o) {
        if ($o['type'] === 'MODIFIER_LIST') {
            foreach ($o['modifier_list_data']['modifiers'] ?? [] as $m) $cat['mods'][$o['id']][mb_strtolower(trim($m['modifier_data']['name'] ?? ''))] = $m['id'];
        } elseif ($o['type'] === 'ITEM' && empty($o['is_deleted'])) {
            $d = $o['item_data'] ?? [];
            $var = $d['variations'][0]['id'] ?? null;
            if (!$var) continue;
            $cat['items'][mb_strtolower(trim($d['name'] ?? ''))] = ['var' => $var, 'lists' => array_map(fn($x) => $x['modifier_list_id'], $d['modifier_list_info'] ?? [])];
        }
    }
    if ($objs !== null) @file_put_contents($cache, json_encode($cat));
}

$lineItems = [];
foreach ($clean as $c) {
    $note = trim(($c['off'] ? implode(', ', $c['off']) : '') . ($c['note'] ? ($c['off'] ? '. ' : '') . $c['note'] : ''));
    $sqItem = $cat['items'][mb_strtolower($c['it']['name'])] ?? null;
    if ($sqItem) {
        $li = ['catalog_object_id' => $sqItem['var'], 'quantity' => (string) $c['qty']];
        $mods = []; $unmatched = [];
        foreach ($c['off'] as $o) {
            $found = null;
            foreach ($sqItem['lists'] as $lid) { if (isset($cat['mods'][$lid][mb_strtolower($o)])) { $found = $cat['mods'][$lid][mb_strtolower($o)]; break; } }
            if ($found) $mods[] = ['catalog_object_id' => $found]; else $unmatched[] = $o;
        }
        if ($mods) $li['modifiers'] = $mods;
        $extra = trim(implode(', ', $unmatched) . ($c['note'] ? ($unmatched ? '. ' : '') . $c['note'] : ''));
        if ($extra !== '') $li['note'] = mb_substr($extra, 0, 500);
    } else {
        $li = ['name' => $c['it']['name'], 'quantity' => (string) $c['qty'], 'base_price_money' => ['amount' => (int) $c['it']['price'], 'currency' => 'USD']];
        if ($note !== '') $li['note'] = mb_substr($note, 0, 500);
    }
    $lineItems[] = $li;
}

$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$here = $scheme . '://' . ($_SERVER['HTTP_HOST'] ?? 'veroagency.co') . dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/work/mucho-taco/api/checkout.php'));
$body = [
    'idempotency_key' => bin2hex(random_bytes(16)),
    'order' => [
        'location_id' => $cfg['location_id'],
        'line_items' => $lineItems,
        'pricing_options' => ['auto_apply_taxes' => true],
        'fulfillments' => [[
            'type' => 'PICKUP', 'state' => 'PROPOSED',
            'pickup_details' => ['schedule_type' => 'ASAP', 'recipient' => ['display_name' => $name, 'phone_number' => $phone]],
        ]],
    ],
    'checkout_options' => ['redirect_url' => rtrim($here, '/') . '/thanks.html', 'ask_for_shipping_address' => false],
    'pre_populated_data' => ['buyer_phone_number' => $phone],
];
[$code, $r] = sq($cfg, 'POST', '/v2/online-checkout/payment-links', $body);
$url = $r['payment_link']['url'] ?? null;
if ($code !== 200 || !$url) {
    @error_log('[mucho checkout] Square ' . $code . ' ' . json_encode($r['errors'] ?? []));
    out(['error' => 'square'], 502);
}
out(['url' => $url]);
