#!/usr/bin/env python3
"""Builds the "Game guide" section (crawlable text + structured data) into every game page.

Run from the repo root:  python3 scripts/build_guides.py
It replaces everything between <!-- nk-guide:start --> and <!-- nk-guide:end --> (or inserts it before </body>),
and the VideoGame / BreadcrumbList JSON-LD between <!-- nk-ld:start --> and <!-- nk-ld:end --> in <head>.
"""
import html, json, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = 'https://nikolympiagames.com'

G = {
 'void-survivors': dict(file='game.html', url='/game.html', name='Void Survivors', genre='Survival roguelike', cat='Action',
   intro="Void Survivors is a free survival roguelike you play right in your browser. Waves of enemies pour in from every side while you level up, pick new weapons and evolve them into stronger forms. Every tenth level a boss arrives, and the longer you last the crazier the screen gets.",
   how=["Move to dodge enemies — your weapons fire on their own.", "Pick up the XP gems enemies drop to level up, then choose a new weapon or an upgrade.", "Max out a weapon and combine it with the right item to <b>evolve</b> it into a much stronger version.", "A <b>boss</b> appears every 10 levels. Beat it for a big reward chest.", "Coins you earn are kept between runs: spend them in the shop on permanent upgrades (health, damage, speed, XP, range, starting level)."],
   controls="WASD or arrow keys to move · Touch: drag anywhere to move · P or Esc to pause",
   features=["Dozens of weapons and evolutions", "Boss fight every 10 levels", "Permanent upgrades bought with coins you earn in runs", "Several characters with their own starting weapon", "Global leaderboard verified by our score server"],
   faq=[("How do I get a high score?", "Your score is kills plus ten points per second survived. Focus on surviving: area weapons and movement speed upgrades help the most."), ("Do my coins save?", "Yes. Coins and shop upgrades are stored on our server, so they stay safe and follow your account if you sign in.")],
   similar=['astro-rampage', 'survival-danmaku', 'crypt-delver']),
 'ascension-protocol': dict(file='ascension.html', url='/ascension.html', name='Ascension Protocol', genre='Idle / incremental', cat='Idle',
   intro="Ascension Protocol is a long-form idle clicker about an AI waking up. Start by clicking for compute, then automate, research, expand across a network map and finally into space. Six phases and five currencies give you days of progression, and the game keeps producing while you are away.",
   how=["Click the core to generate compute, then buy generators that produce it automatically.", "Spend resources on research to unlock new mechanics and the next phase.", "Expand across the <b>network map</b> and later build <b>space colonies</b>.", "Use <b>quantum bursts</b> for big temporary boosts.", "Close the tab and come back later: offline progress is added when you return (up to 8 hours)."],
   controls="Mouse or touch to click and buy · Works on desktop and mobile",
   features=["Six progression phases", "Five currencies and a research tree", "Network map and space colonies", "Offline progress", "Global protocol-rating leaderboard"],
   faq=[("Is there an end?", "Yes — the protocol has a real endgame in the later phases, plus a leaderboard rating to chase."), ("Does it save?", "Progress saves in your browser automatically, and in the cloud if you sign in.")],
   similar=['last-bastion', 'crypt-delver', 'fusion-2048']),
 'up-or-lose': dict(file='up-or-lose.html', url='/up-or-lose.html', name='Up or Lose', genre='Vertical platformer', cat='Arcade',
   intro="Up or Lose is a fast vertical climbing game: you jump automatically, and your only job is to steer onto the next platform before you fall. Moving platforms, boosts and hazards keep every run different. It takes seconds to start and one more try is always tempting.",
   how=["You jump automatically every time you land.", "Steer left and right to land on platforms higher up.", "Grab boosts for a big jump, and avoid hazards and poison.", "Falling off the bottom of the screen ends the run.", "Your score is the height you reach — beat your best and climb the global board."],
   controls="Arrow keys or A / D to steer · Touch: tap or hold the left / right side of the screen",
   features=["One-button simplicity, high skill ceiling", "Moving platforms, boosts and hazards", "Short runs, instant restarts", "Global height leaderboard"],
   faq=[("What is a good height?", "Getting past 20,000 is solid; the top of the board is above 40,000."), ("Does it work on phones?", "Yes, it is built for touch as well as keyboard.")],
   similar=['pulse-runner', 'neon-serpent', 'shatter-break']),
 'survival-danmaku': dict(file='bullet-hell/index.html', url='/bullet-hell/', name='Survival Danmaku', genre='Bullet hell', cat='Action',
   intro="Survival Danmaku is a pure bullet-hell dodging game. There is no shooting: bullet patterns fill the screen and you weave through them for as long as you can. Patterns get faster and denser over time, and grazing bullets on purpose gives bonus points.",
   how=["Move your tiny hitbox through the gaps in the bullet patterns.", "Hold <b>Shift</b> for focus mode: slower, precise movement.", "Fly close to bullets without touching them to <b>graze</b> for bonus points.", "One hit ends the run — your score is how long you survived."],
   controls="WASD or arrow keys to move · Shift for focus (slow) mode · Touch: drag to move",
   features=["Dozens of escalating bullet patterns", "Focus mode and graze scoring", "Runs of 30 seconds to several minutes", "Global survival-time leaderboard"],
   faq=[("Is there a way to shoot?", "No — Survival Danmaku is about dodging only. Your score is the time you survive."), ("Any tips?", "Watch the gaps, not the bullets, and use focus mode for tight spots.")],
   similar=['void-survivors', 'astro-rampage', 'up-or-lose']),
 'drift-city': dict(file='games/drift-city/index.html', url='/games/drift-city/', name='Drift City', genre='Open-world drifting', cat='Racing',
   intro="Drift City is a free open-world drifting game in a real-textured 3D city. Slide through a downtown of glass towers, blast around a highway ring, thread container alleys at the docks and launch off ramps in the rally yard. Chain drifts for a multiplier up to ×6, outrun the police in Hot Pursuit, then spend your coins on faster cars.",
   similar=['nikolympia-strike', 'pulse-runner', 'astro-rampage'],
   faq=[("How do I drift?", "Hold Space (the handbrake) while you turn to break the rear wheels loose, then steer the other way and keep the throttle on to hold the slide."), ("How do I get new cars?", "Every run earns coins (your score divided by 40). They are kept on our server, and you spend them in the garage on the menu."), ("Is there a night mode?", "Yes: Midnight Rush is the same three-minute challenge at night, with lit windows, street lamps and a ×1.25 score bonus."), ("Is there a police chase?", "Yes: in Hot Pursuit the cops hunt you through the night city. Every 25 seconds the heat rises and another, faster police car joins. Keep moving — if you are slow with a cop beside you, the BUSTED meter fills and the run ends.")]),
 'road-hopper': dict(file='games/road-hopper/index.html', url='/games/road-hopper/', name='Road Hopper', genre='Road-crossing arcade', cat='Arcade',
   intro="Road Hopper is a free one-tap arcade game in a chunky 3D world. Guide a little fox across busy roads, rushing rivers and railways: time your hops between cars and trucks, ride floating logs, wait when the train light flashes red and grab coins on the way. The world keeps creeping forward, so you can't stand still for long.",
   similar=['up-or-lose', 'pulse-runner', 'neon-serpent'],
   faq=[("How do I play on a phone?", "Tap anywhere to hop forward. Swipe left, right or down to hop sideways or back."), ("Why did I lose when I stood still?", "The world slowly moves forward. If you fall off the bottom of the screen, the run ends — keep hopping."), ("What's the difference between Classic and Rush?", "Rush moves the world forward about twice as fast, and traffic is a little quicker. Scores count the same.")]),
 'sky-stacker': dict(file='games/sky-stacker/index.html', url='/games/sky-stacker/', name='Sky Stacker', genre='Stacking arcade', cat='Arcade',
   intro="Sky Stacker is a free one-tap 3D stacking game. A slab slides across the top of your tower — tap to drop it. Anything hanging over the edge is sliced off, so every miss makes the tower narrower. Land it exactly for a perfect drop; chain three perfects and the slab grows back. How high can you build before it topples?",
   similar=['road-hopper', 'stack-storm', 'up-or-lose'],
   faq=[("What counts as a perfect drop?", "Landing the slab almost exactly on top of the one below. Perfect drops don't lose any size, and three in a row make the slab grow back a little."), ("What is Turbo mode?", "The slabs slide fast from the very first one. Same scoring, much less time to react.")]),
 'helix-drop': dict(file='games/helix-drop/index.html', url='/games/helix-drop/', name='Helix Drop', genre='Helix arcade', cat='Arcade',
   intro="Helix Drop is a free 3D helix game you play with one finger. A ball bounces on a twisting tower of rings — drag to spin the tower so the ball drops through the gaps. Red segments end the run, but fall through three rings in a row and the ball turns into a fireball that smashes the next ring, red or not. Every 25 rings the colours change and the red gets meaner.",
   similar=['sky-stacker', 'road-hopper', 'shatter-break'],
   faq=[("How do I become a fireball?", "Drop through three rings in a row without bouncing. The next ring you hit is smashed, even if you land on red."), ("What is Inferno mode?", "There is red on the rings from the very start and the gaps are narrower. Scores count the same.")]),
 'neon-slope': dict(file='games/neon-slope/index.html', url='/games/neon-slope/', name='Neon Slope', genre='Slope runner', cat='Arcade',
   intro="Neon Slope is a free 3D slope game: a ball rolls down an endless glowing track that keeps getting faster, and you steer it left and right. Stay on the tiles, weave around holes and red blocks, survive the one-lane bridges and see how many metres you can roll. It works with arrow keys on a computer or by holding the sides of the screen on a phone.",
   similar=['helix-drop', 'pulse-runner', 'road-hopper'],
   faq=[("How do I steer on a phone?", "Hold the left half of the screen to roll left and the right half to roll right."), ("Is there always a way through?", "Yes. Every stretch of track has at least one open lane, and when the open lane shifts both lanes stay open for a moment."), ("What is Hyper mode?", "The ball starts fast and the track is meaner from the first metre. Distance counts the same.")]),
 'hoop-flick': dict(file='games/hoop-flick/index.html', url='/games/hoop-flick/', name='Hoop Flick', genre='Basketball arcade', cat='Sports',
   intro="Hoop Flick is a free 3D basketball game: swipe up to flick the ball at the hoop, with the length of your swipe setting the power. A clean swish is worth 3, any other basket 2, and three baskets in a row put you on fire for bonus points. Play the 60-second Arcade, where the hoop starts sliding after ten baskets, or the endless Streak mode where three misses end the run.",
   similar=['helix-drop', 'sky-stacker', 'road-hopper'],
   faq=[("How do I shoot on a computer?", "Drag upward with the mouse, just like a swipe — or press Space for a quick straight shot."), ("How do I score a swish?", "Land the ball through the hoop without touching the rim or the backboard. A swish is worth 3 points instead of 2.")]),
 'neon-serpent': dict(file='games/neon-serpent/index.html', url='/games/neon-serpent/', name='Neon Serpent', genre='Snake arcade', cat='Arcade',
   intro="Neon Serpent is the classic snake game, rebuilt in glowing 3D. Eat orbs to grow, chain them into combos for multiplied points, grab power-ups and dash past the hunters that roam the board from level 3. Three modes keep it fresh: Classic, Portal and Maze.",
   similar=['stack-storm', 'pulse-runner', 'shatter-break'],
   faq=[("What do the coloured orbs do?", "Gold orbs are worth five times more but vanish fast; blue orbs shrink you by three, which helps in tight spots."), ("How does the dash work?", "It charges as you eat. Press Space to burst forward four tiles — you can even jump over a hunter.")]),
 'stack-storm': dict(file='games/stack-storm/index.html', url='/games/stack-storm/', name='Stack Storm', genre='Falling-block puzzle', cat='Puzzle',
   intro="Stack Storm is a modern falling-block puzzle game done right: hold piece, ghost preview, T-spins, combos and back-to-back bonuses. Play endless Marathon, a two-minute Blitz, or Storm mode where garbage rows rise from below.",
   similar=['fusion-2048', 'neon-serpent', 'shatter-break'],
   faq=[("What is a T-spin?", "Rotating a T piece into a tight slot right before it locks. Clearing lines with a T-spin is worth far more than a normal clear."), ("Which mode is best for a high score?", "Storm gives ×1.5 score, Marathon lets you play the longest.")]),
 'shatter-break': dict(file='games/shatter-break/index.html', url='/games/shatter-break/', name='Shatter Break', genre='Brick breaker', cat='Arcade',
   intro="Shatter Break is a fast brick breaker with lasers, multiball, fireballs, exploding TNT bricks and a boss fight every fifth stage. Chain hits without touching the paddle to build a score multiplier.",
   similar=['neon-serpent', 'astro-rampage', 'stack-storm'],
   faq=[("How do I beat the boss?", "Hit its glowing core repeatedly. Lasers and multiball make the fight much shorter."), ("Which capsules should I avoid?", "The red shrink and speed capsules make the paddle smaller or the ball faster.")]),
 'astro-rampage': dict(file='games/astro-rampage/index.html', url='/games/astro-rampage/', name='Astro Rampage', genre='Twin-stick shooter', cat='Action',
   intro="Astro Rampage is a twin-stick space shooter. Clear waves of rocks, chasers, gunners and splitters, collect credits and spend them in the hangar between waves on damage, multishot, shields, drones and bombs. Every fifth wave a mothership arrives.",
   similar=['void-survivors', 'survival-danmaku', 'shatter-break'],
   faq=[("What should I upgrade first?", "Damage and fire rate early, then multishot and the magnet so credits come to you."), ("When should I use a bomb?", "When the screen fills with bullets — a bomb clears them all and damages everything nearby.")]),
 'pulse-runner': dict(file='games/pulse-runner/index.html', url='/games/pulse-runner/', name='Pulse Runner', genre='Endless runner', cat='Arcade',
   intro="Pulse Runner is an endless neon runner. Jump, double jump and slide through spikes, pits and barriers, stomp drones for bonus points, and finish three missions every run. Every 1,000 metres you reach a new biome and the speed goes up. Coins you collect unlock runner skins.",
   similar=['up-or-lose', 'neon-serpent', 'stack-storm'],
   faq=[("How do I unlock skins?", "Collect coins during runs. They are saved on our server and can be spent on skins in the menu."), ("What are missions?", "Three goals per run, like stomping drones or reaching a distance. Completing them gives big score bonuses.")]),
 'fusion-2048': dict(file='games/fusion-2048/index.html', url='/games/fusion-2048/', name='Fusion 2048', genre='Number puzzle', cat='Puzzle',
   intro="Fusion 2048 is the classic number-merging puzzle with smooth animations, combo bonuses, undo, and two powers: the Hammer and the Swap. Play the original 4×4, a bigger 5×5 Mega board, or the timed three-minute Rush mode.",
   similar=['stack-storm', 'crypt-delver', 'neon-serpent'],
   faq=[("What is the best strategy?", "Keep your biggest tile in a corner and build towards it along one edge."), ("How do I get powers?", "Reaching 128, 512 and 2048 grants a Hammer or a Swap.")]),
 'last-bastion': dict(file='games/last-bastion/index.html', url='/games/last-bastion/', name='Last Bastion', genre='Tower defense', cat='Strategy',
   intro="Last Bastion is a tower defense game with six towers, four upgrade tiers each and endless waves. Armored tanks, healers, shielded enemies and a boss every ten waves test your build across three maps.",
   similar=['crypt-delver', 'ascension-protocol', 'astro-rampage'],
   faq=[("Which tower is best?", "There is no single best: Cannons for groups, Frost to slow, Railguns against armor, Tesla for chains. Mix them."), ("Can I speed up the game?", "Yes — press F for 2× speed, and Space to call the next wave early for bonus gold.")]),
 'crypt-delver': dict(file='games/crypt-delver/index.html', url='/games/crypt-delver/', name='Crypt Delver', genre='Roguelike dungeon crawler', cat='Strategy',
   intro="Crypt Delver is a turn-based roguelike: every floor is generated fresh, monsters only act when you do, and death is permanent. Find loot, potions and scrolls, level up, pray at shrines and fight a boss every five floors. Each floor gets tougher than the last.",
   similar=['last-bastion', 'void-survivors', 'fusion-2048'],
   faq=[("Is it turn-based?", "Yes. Nothing moves until you do, so take your time on every step."), ("How do I survive deeper floors?", "Equip every weapon and armor upgrade, keep potions for emergencies and use Blink scrolls to escape bad fights.")]),
 'nikolympia-strike': dict(file='games/strike/index.html', url='/games/strike/', name='Nikolympia Strike', genre='3D multiplayer shooter', cat='Shooter',
   intro=None, similar=['astro-rampage', 'void-survivors', 'last-bastion']),
}

# Arcade games: how-to, controls and modes come straight from each game's own config.
def arcade_cfg(gid):
    p = ROOT / 'games' / gid / 'game.js'
    if not p.exists():
        return {}
    s = p.read_text()
    out = {}
    m = re.search(r"controls:\s*'([^']*)'", s)
    if m: out['controls'] = m.group(1)
    m = re.search(r"howTo:\s*\[([\s\S]*?)\]", s)
    if m: out['how'] = [x.replace("\\'", "'") for x in re.findall(r"'((?:[^'\\]|\\.)*)'", m.group(1))]
    m = re.search(r"modes:\s*\[([\s\S]*?)\]\s*,", s)
    if m: out['modes'] = re.findall(r"name:\s*'([^']*)',\s*desc:\s*'([^']*)'", m.group(1))
    return out

def strip(s):
    return re.sub(r'<[^>]+>', '', s)

def build(gid, g):
    cfg = arcade_cfg(gid)
    how = g.get('how') or cfg.get('how') or []
    controls = g.get('controls') or cfg.get('controls') or ''
    modes = cfg.get('modes') or []
    feats = g.get('features') or ([f'{m[0]} mode — {m[1]}' for m in modes] + ['Global leaderboard verified by our score server', 'Earn XP toward your Nikolympia player level'])
    faq = list(g.get('faq') or []) + [
        (f"Is {g['name']} free?", f"Yes. {g['name']} is completely free to play in your browser on desktop and mobile — no download, no install, no account needed."),
        ("Is there a leaderboard?", "Yes. Every score is checked by our server against the real time played, so the board only shows real runs."),
    ]
    sim = [G[s] for s in g['similar'] if s in G]
    li = lambda xs: ''.join(f'<li>{x}</li>' for x in xs)
    page = f"""<!-- nk-guide:start -->
<article class="nk-guide" id="nk-guide" aria-labelledby="nk-guide-title">
  <button type="button" class="nk-guide-close" aria-label="Close guide" data-nk-guide-close>&times;</button>
  <nav class="nk-guide-crumbs" aria-label="Breadcrumb"><a href="/">Games</a> › <a href="/#games">{html.escape(g['cat'])}</a> › <span>{html.escape(g['name'])}</span></nav>
  <h1 id="nk-guide-title">{html.escape(g['name'])} — play free online</h1>
  <p class="nk-guide-meta">{html.escape(g['genre'])} · Free · Browser (desktop &amp; mobile) · By Nikolympia Games</p>
  <p>{html.escape(g['intro'])}</p>
  <h2>How to play {html.escape(g['name'])}</h2>
  <ul>{li(how)}</ul>
  <h2>Controls</h2>
  <p>{html.escape(controls)}</p>
  <h2>Features</h2>
  <ul>{li(html.escape(f) for f in feats)}</ul>
  <h2>FAQ</h2>
  {''.join(f'<h3>{html.escape(q)}</h3><p>{html.escape(a)}</p>' for q, a in faq)}
  <h2>More games like {html.escape(g['name'])}</h2>
  <ul class="nk-guide-more">{''.join(f'<li><a href="{s["url"]}"><img src="/covers/sm/{k}.webp" alt="" loading="lazy" width="96" height="54"><span>{html.escape(s["name"])}</span></a></li>' for k, s in ((k, G[k]) for k in g['similar']))}</ul>
  <p class="nk-guide-foot"><a href="/">← All free games on Nikolympia</a> · <a href="/leaderboards.html">Leaderboards</a></p>
</article>
<!-- nk-guide:end -->"""
    desc = strip(g['intro'])[:300]
    ld = [{
        "@context": "https://schema.org", "@type": "VideoGame", "name": g['name'], "url": SITE + g['url'],
        "description": desc, "genre": g['genre'], "image": f"{SITE}/covers/{gid}.jpg",
        "gamePlatform": ["Web browser", "Desktop", "Mobile"], "applicationCategory": "Game", "operatingSystem": "Any",
        "playMode": "MultiPlayer" if gid == 'nikolympia-strike' else "SinglePlayer",
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD", "availability": "https://schema.org/InStock"},
        "author": {"@type": "Organization", "name": "Nikolympia Games", "url": SITE},
        "publisher": {"@type": "Organization", "name": "Nikolympia Games", "url": SITE},
    }, {
        "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Games", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": g['name'], "item": SITE + g['url']},
        ]}, {
        "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]}]
    ld_html = "<!-- nk-ld:start -->\n" + "\n".join(f'  <script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in ld) + "\n  <!-- nk-ld:end -->"
    return page, ld_html, desc

def depth_prefix(file):
    return '../' * (file.count('/'))

for gid, g in G.items():
    p = ROOT / g['file']
    s = p.read_text()
    if g.get('intro'):
        page, ld_html, desc = build(gid, g)
        if '<!-- nk-guide:start -->' in s:
            s = re.sub(r'<!-- nk-guide:start -->[\s\S]*?<!-- nk-guide:end -->', page, s)
        else:
            s = s.replace('</body>', page + '\n</body>', 1)
        # old single VideoGame JSON-LD -> replaced by the full set
        s = re.sub(r'\s*<script type="application/ld\+json">\{"@context":"https://schema.org","@type":"VideoGame"[^<]*</script>', '', s)
        if '<!-- nk-ld:start -->' in s:
            s = re.sub(r'<!-- nk-ld:start -->[\s\S]*?<!-- nk-ld:end -->', ld_html, s)
        else:
            s = s.replace('</head>', '  ' + ld_html + '\n</head>', 1)
        if '<meta name="description"' not in s:
            s = s.replace('</title>', '</title>\n  <meta name="description" content="' + html.escape(desc[:155]) + '">', 1)
    pre = depth_prefix(g['file'])
    for tag in (f'<link rel="stylesheet" href="{pre}nk-guide.css">', f'<script src="{pre}nk-guide.js" defer></script>'):
        if tag not in s:
            s = s.replace('</head>', '  ' + tag + '\n</head>', 1)
    if '<link rel="manifest"' not in s:
        s = s.replace('</head>', f'  <link rel="manifest" href="/manifest.webmanifest">\n</head>', 1)
    p.write_text(s)
    print('ok', g['file'], len(re.sub(r'<[^>]+>', ' ', s).split()), 'words')
