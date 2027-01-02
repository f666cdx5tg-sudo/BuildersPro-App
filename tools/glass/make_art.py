#!/usr/bin/env python3
"""The one piece of art behind BuildersPro: a street of row houses at dusk (dark look) or early morning (light look),
light coming from the upper right. Drawn here as vector art, so it stays sharp on any screen and needs no download.
Writes art_{wide,tall}_{dark,light}.svg next to this file."""
import os, random
HERE = os.path.dirname(os.path.abspath(__file__))
DARK = dict(sky=['#070c1f','#101c44','#2b3470','#6b4a80','#c8696b','#f3a564'], at=[0,.26,.5,.68,.84,1], sun='#ffe2ae', glow='#ff9d57',
  far='#7d5a80', mid='#473a68', near=['#2c2448','#33284e','#261f42','#3a2c52'], front=['#120f26','#171230','#0e0c20','#1b1534'], lit='#ffc978', dim='#2b2347', edge='#ffb877', ground='#0a0818', cloud='#ff9a78')
LIGHT = dict(sky=['#a9cdf5','#c3dcf8','#dbe8fa','#f2e8ee','#fbdcc4','#ffcf9d'], at=[0,.28,.5,.68,.85,1], sun='#fffdf2', glow='#ffd9a0',
  far='#ccd0e6', mid='#adb7d8', near=['#8f9cc6','#98a4cb','#8795c1','#a0abcf'], front=['#64749f','#6d7ca6','#5c6c98','#7584ac'], lit='#ffe9b8', dim='#5a6993', edge='#fff1d6', ground='#4f5f8b', cloud='#ffffff')
def f(x): return ('%.1f' % x).rstrip('0').rstrip('.')
def rect(x, y, w, h, c, extra=''): return '<path fill="%s" d="M%s %sh%sv%sh-%sz"%s/>' % (c, f(x), f(y), f(w), f(h), f(w), extra)
def street(rnd, W, base, hmin, hmax, wmin, wmax, cols, P, detail):
    """one row of houses: flat roofs with cornices, chimneys, stoops, some lit windows"""
    o = []; x = -rnd.uniform(0, wmin)
    while x < W:
        w = rnd.uniform(wmin, wmax); h = rnd.uniform(hmin, hmax); y = base - h; c = rnd.choice(cols)
        if rnd.random() < .55: o.append(rect(x + w * rnd.choice([.1, .68]), y - h * .09, w * .16, h * .12, c))      # chimney
        o.append(rect(x, y, w + .6, h + 4, c)); cor = max(3, w * .05)
        o.append(rect(x - cor * .5, y - cor * .4, w + cor, cor, c)); o.append(rect(x - cor * .5, y - cor * .4, w + cor, max(1, cor * .22), P['edge'], ' opacity=".5"'))   # cornice, lit from above
        o.append(rect(x + w - max(1, w * .012), y + cor, max(1, w * .012), h, P['edge'], ' opacity=".28"'))                                                                    # light on the right side
        if detail:
            n = 3 if w > wmin * 1.15 else 2; ww = w / (n * 2 + 1); wh = ww * 1.75; yy = y + cor * 2.6; on = []; off = []
            while yy + wh < base - wh * .6:
                for i in range(n): (on if rnd.random() < .2 else off).append('M%s %sh%sv%sh-%sz' % (f(x + ww * (i * 2 + 1)), f(yy), f(ww), f(wh), f(ww)))
                yy += wh * 1.75
            if off: o.append('<path fill="%s" opacity=".75" d="%s"/>' % (P['dim'], ''.join(off)))
            if on: o.append('<path fill="%s" opacity=".92" d="%s"/>' % (P['lit'], ''.join(on)))
        x += w
    return ''.join(o)
def towers(rnd, W, base, hmin, hmax, c, wa, wb):
    d = 'M0 %s' % f(base); x = 0
    while x < W:
        w = rnd.uniform(wa, wb); h = rnd.uniform(hmin, hmax); d += 'L%s %sh%s' % (f(x), f(base - h), f(w)); x += w
        if rnd.random() < .5: g = rnd.uniform(4, 16); d += 'V%sh%s' % (f(base - hmin * .7), f(g)); x += g
    return '<path fill="%s" d="%sV%sz"/>' % (c, d, f(base))
def crane(x, base, h, c):
    s = h / 100; a = 'M%s %sV%s' % (f(x), f(base), f(base - h)); j = base - h * .86
    a += 'M%s %sH%s' % (f(x - 24 * s), f(j), f(x + 74 * s)); a += 'M%s %sL%s %sL%s %s' % (f(x - 24 * s), f(j), f(x), f(base - h), f(x + 70 * s), f(j)); a += 'M%s %sv%s' % (f(x + 52 * s), f(j), f(26 * s))
    return '<path fill="none" stroke="%s" stroke-width="%s" d="%s"/>' % (c, f(2.2 * s), a) + rect(x - 24 * s, j, 10 * s, 7 * s, c)
def tank(x, base, s, c): return '<path fill="%s" d="M%s %sl%s-%sl%s %sv%sh-%sz"/>' % (c, f(x), f(base - 34 * s), f(11 * s), f(9 * s), f(11 * s), f(9 * s), f(18 * s), f(22 * s)) + '<path stroke="%s" stroke-width="%s" d="M%s %sv%sM%s %sv%s"/>' % (c, f(1.6 * s), f(x + 3 * s), f(base - 17 * s), f(20 * s), f(x + 19 * s), f(base - 17 * s), f(20 * s))
def draw(W, H, P, tall):
    r = random.Random(12); k = 1.0 if tall else 1.15; hz = H * (.80 if tall else .76); sx, sy = W * (.74 if tall else .72), hz - H * .05; R = W * .075 if tall else W * .03
    o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" preserveAspectRatio="xMidYMax slice"><defs>' % (W, H),
      '<linearGradient id="s" x1=".1" y1="0" x2="0" y2="1">' + ''.join('<stop offset="%s" stop-color="%s"/>' % (f(a * 100) + '%', c) for a, c in zip(P['at'], P['sky'])) + '</linearGradient>',
      '<radialGradient id="g"><stop offset="0" stop-color="%s" stop-opacity=".95"/><stop offset=".28" stop-color="%s" stop-opacity=".5"/><stop offset="1" stop-color="%s" stop-opacity="0"/></radialGradient>' % (P['sun'], P['glow'], P['glow']),
      '<linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="%s" stop-opacity="0"/><stop offset="1" stop-color="%s" stop-opacity=".55"/></linearGradient>' % (P['glow'], P['glow']),
      '<linearGradient id="c"><stop offset="0" stop-color="%s" stop-opacity="0"/><stop offset=".6" stop-color="%s" stop-opacity=".38"/><stop offset="1" stop-color="%s" stop-opacity="0"/></linearGradient>' % ((P['cloud'],) * 3),
      '</defs>',
      '<path fill="url(#s)" d="M0 0h%dv%dH0z"/>' % (W, H)]
    o.append('<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="url(#g)" opacity=".5"/>' % (f(sx), f(sy), f(W * (1.1 if tall else .62)), f(H * (.42 if tall else .62))))   # wide light from the sun
    o.append('<circle cx="%s" cy="%s" r="%s" fill="url(#g)"/>' % (f(sx), f(sy), f(R * 5))); o.append('<circle cx="%s" cy="%s" r="%s" fill="%s"/>' % (f(sx), f(sy), f(R), P['sun']))
    for i in range(9 if tall else 11):   # long thin clouds
        cw = r.uniform(.25, .7) * W; cx = r.uniform(-.1, .8) * W; cy = hz - H * r.uniform(.07, .42); ch = r.uniform(2, 7) * k
        o.append('<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="url(#c)"/>' % (f(cx + cw / 2), f(cy), f(cw / 2), f(ch)))
    u = H * .01
    o.append(towers(r, W, hz + 2 * u, 3 * u, 9 * u, P['far'], W * (.03 if tall else .012), W * (.08 if tall else .035))); o.append(crane(W * (.2 if tall else .3), hz + 2 * u, 16 * u, P['far']))
    o.append('<path fill="url(#h)" d="M0 %sh%dv%sH0z"/>' % (f(hz - 9 * u), W, f(11 * u)))
    o.append(towers(r, W, hz + 5 * u, 4 * u, 7.5 * u, P['mid'], W * (.06 if tall else .02), W * (.12 if tall else .05)))
    for t in ([.52] if tall else [.18, .55, .86]): o.append(tank(W * t, hz - 1.2 * u, u * .13, P['mid']))
    nw = W * (.13 if tall else .034); o.append(street(r, W, hz + 15 * u, 12.5 * u, 15.5 * u, nw, nw * 1.35, P['near'], P, True))
    o.append('<path fill="url(#h)" opacity=".5" d="M0 %sh%dv%sH0z"/>' % (f(hz + 1 * u), W, f(9 * u)))
    fw = W * (.24 if tall else .06); o.append(street(r, W, H + 2 * u, 12 * u, 16.5 * u, fw, fw * 1.3, P['front'], P, True))
    o.append('</svg>'); return ''.join(o)
for n, P in (('dark', DARK), ('light', LIGHT)):
    for m, W, H in (('wide', 2560, 1300), ('tall', 1000, 2100)):
        s = draw(W, H, P, m == 'tall'); open(os.path.join(HERE, 'art_%s_%s.svg' % (m, n)), 'w').write(s); print(m, n, len(s) // 1024, 'KB')
