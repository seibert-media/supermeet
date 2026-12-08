// snow falling from the top, piling up on the event titles. white at
// christmas, colourful confetti on Rosenmontag, Faschingsdienstag and the
// celebrations from the config.

SNOW_FLAKES = 100;
SNOW_BUCKET = 2; // px of title width per pile height bucket
SNOW_SLOPE = 2; // px height difference between buckets before snow slides off
SNOW_SLOT_RADIUS = 2; // buckets, gaps between letters up to about 2 * radius buckets wide count as slots
SNOW_SLOT_DEPTH = 12; // px, how much deeper than its surroundings a slot has to be
SNOW_STICK_CHANCE = 0.25; // chance of a flake resting on a title instead of passing through
SNOW_COLOURS = {
    christmas: ['#FFFFFF'],
    confetti: ['#E53935', '#FDD835', '#43A047', '#1E88E5', '#8E24AA', '#FB8C00', '#EC407A'],
};

snow_canvas = null;
snow_ctx = null;
snow_flakes = [];
snow_piles = {};
snow_theme_name = null;


// easter sunday, anonymous gregorian algorithm (meeus/jones/butcher)
function snow_easter(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
}


function snow_same_day(a, b) {
    return a.getFullYear() == b.getFullYear() && a.getMonth() == b.getMonth() && a.getDate() == b.getDate();
}


// which theme to show today, or null for none. confetti wins over christmas.
function snow_theme() {
    const now = new Date();
    const month_day = String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    if (typeof SNOW_CELEBRATIONS !== 'undefined' && SNOW_CELEBRATIONS.indexOf(month_day) >= 0) {
        return 'confetti';
    }

    const easter = snow_easter(now.getFullYear());
    const rosenmontag = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() - 48);
    const faschingsdienstag = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() - 47);
    if (snow_same_day(now, rosenmontag) || snow_same_day(now, faschingsdienstag)) {
        return 'confetti';
    }

    if (now.getMonth() == 11 && now.getDate() <= 26) {
        return 'christmas';
    }
    return null;
}


function snow_new_flake(anywhere) {
    const r = 1.5 + Math.random() * 2.5;
    return {
        x: Math.random() * snow_canvas.width,
        y: anywhere ? Math.random() * snow_canvas.height : -r,
        r: r,
        speed: 0.4 + r * 0.3,
        phase: Math.random() * Math.PI * 2,
        colour: Math.floor(Math.random() * SNOW_COLOURS[snow_theme_name].length),
    };
}


// distance from the top of the text node to its first baseline
function snow_baseline(node) {
    // not a <span>, those get styled in titles
    const marker = make_element('b');
    marker.style.display = 'inline-block';
    marker.style.height = '0';
    marker.style.width = '0';
    node.parentNode.insertBefore(marker, node);
    const range = document.createRange();
    range.selectNodeContents(node);
    const baseline = marker.getBoundingClientRect().bottom - range.getClientRects()[0].top;
    marker.remove();
    return baseline;
}


// the top of the letters in one line of the text node, measured by drawing
// the characters onto a canvas. returns one offset from line.top per bucket,
// or null for buckets without any letter.
function snow_contour(node, line) {
    const style = window.getComputedStyle(node.parentNode);
    const font_size = parseFloat(style.fontSize);
    const margin = Math.ceil(font_size * 0.5); // room for accents above the line box
    const width = Math.ceil(line.width);
    const height = Math.ceil(line.height) + margin;

    const canvas = make_element('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    ctx.fillStyle = '#000000';
    const baseline = margin + snow_baseline(node);

    const text = node.textContent;
    const range = document.createRange();
    for (let i = 0; i < text.length;) {
        const length = text.codePointAt(i) > 0xFFFF ? 2 : 1;
        range.setStart(node, i);
        range.setEnd(node, i + length);
        const rect = range.getBoundingClientRect();
        if (rect.width > 0 && Math.abs(rect.top - line.top) < 1) {
            ctx.fillText(text.substr(i, length), rect.left - line.left, baseline);
        }
        i += length;
    }

    const pixels = ctx.getImageData(0, 0, width, height).data;
    const contour = new Array(Math.ceil(width / SNOW_BUCKET)).fill(null);
    for (let x = 0; x < width; x++) {
        const bucket = Math.floor(x / SNOW_BUCKET);
        for (let y = 0; y < height; y++) {
            if (pixels[(y * width + x) * 4 + 3] > 128) {
                if (contour[bucket] === null || y - margin < contour[bucket]) {
                    contour[bucket] = y - margin;
                }
                break;
            }
        }
    }
    return snow_drop_slots(contour);
}


// tight letter spacing leaves narrow, deep slots between letters (like
// between "V" and "S"). snow would pile up in those as thin white bars, so
// let it fall through instead. a slot is where a morphological closing of
// the contour (which fills pits narrower than the window) lifts it a lot.
function snow_drop_slots(contour) {
    const length = contour.length;

    // gaps without letters count as bottomless
    function window_extreme(values, b, pick) {
        let result = null;
        for (let w = Math.max(0, b - SNOW_SLOT_RADIUS); w <= Math.min(length - 1, b + SNOW_SLOT_RADIUS); w++) {
            const value = values[w] === null ? Infinity : values[w];
            result = result === null ? value : pick(result, value);
        }
        return result;
    }

    const dilated = [];
    for (let b = 0; b < length; b++) {
        dilated.push(window_extreme(contour, b, Math.min));
    }

    const result = contour.slice();
    for (let b = 0; b < length; b++) {
        if (contour[b] === null) {
            continue;
        }
        const closed = window_extreme(dilated, b, Math.max);
        if (contour[b] - closed > SNOW_SLOT_DEPTH) {
            result[b] = null;
        }
    }
    return result;
}


// the text lines of all event titles, each with the pile of snow resting on it
function snow_surfaces() {
    const piles = {};
    const surfaces = [];
    const titles = document.querySelectorAll('#supermeet h2:not(.no-snow)');

    // measuring the letters needs the real font, not the fallback
    if (document.fonts && document.fonts.status != 'loaded') {
        return surfaces;
    }

    for (let t = 0; t < titles.length; t++) {
        // only direct text, the multi view puts the room name in a <span>
        for (let c = 0; c < titles[t].childNodes.length; c++) {
            const node = titles[t].childNodes[c];
            if (node.nodeType != Node.TEXT_NODE) {
                continue;
            }

            const range = document.createRange();
            range.selectNodeContents(node);
            const rects = range.getClientRects();

            for (let i = 0; i < rects.length; i++) {
                const rect = rects[i];
                if (rect.width < SNOW_BUCKET) {
                    continue;
                }

                // titles get re-rendered every second, so keep the pile as long
                // as the same text is in the same place, start over otherwise
                const key = [
                    Math.round(rect.left + window.scrollX),
                    Math.round(rect.top + window.scrollY),
                    Math.round(rect.width),
                    node.textContent,
                ].join('|');

                let pile = snow_piles[key];
                if (!pile) {
                    const contour = snow_contour(node, rect);
                    pile = {
                        contour: contour,
                        heights: new Float32Array(contour.length),
                        colours: new Array(contour.length).fill(null),
                    };
                }
                piles[key] = pile;
                surfaces.push({
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    contour: pile.contour,
                    heights: pile.heights,
                    colours: pile.colours,
                });
            }
        }
    }

    // forget piles of titles which are gone or have changed
    snow_piles = piles;
    surfaces.sort((a, b) => a.top - b.top);
    return surfaces;
}


// let snow slide sideways until no step is steeper than SNOW_SLOPE. snow
// sliding off the edge of a letter is lost, sliding snow keeps its colour.
function snow_settle(surface, i) {
    const contour = surface.contour;
    const heights = surface.heights;
    const colours = surface.colours;

    // height of the snow surface, counted upwards
    function level(b) {
        if (b < 0 || b >= heights.length || contour[b] === null) {
            return null;
        }
        return heights[b] - contour[b];
    }

    while (heights[i] > 0.01) {
        const own = level(i);
        // past the edge of a letter, the snow could rest on nothing
        const left = level(i - 1) === null ? -contour[i] : level(i - 1);
        const right = level(i + 1) === null ? -contour[i] : level(i + 1);
        const lower = Math.min(left, right);
        const excess = own - lower - SNOW_SLOPE;

        if (excess <= 0.01) {
            return;
        }

        const target = left <= right ? i - 1 : i + 1;
        const amount = Math.min(excess / 2, heights[i]);
        heights[i] -= amount;
        if (level(target) === null) {
            return;
        }
        heights[target] += amount;
        colours[target] = colours[i];
        i = target;
    }
}


function snow_update(surfaces) {
    const width = snow_canvas.width;
    const height = snow_canvas.height;

    for (let n = 0; n < snow_flakes.length; n++) {
        const flake = snow_flakes[n];
        const prev_bottom = flake.y + flake.r;

        flake.phase += 0.02;
        flake.x += Math.sin(flake.phase) * 0.4;
        flake.y += flake.speed;

        if (flake.x < 0) {
            flake.x += width;
        } else if (flake.x >= width) {
            flake.x -= width;
        }

        for (const surface of surfaces) {
            if (flake.x < surface.left || flake.x >= surface.left + surface.width) {
                continue;
            }

            const bucket = Math.floor((flake.x - surface.left) / SNOW_BUCKET);
            if (surface.contour[bucket] === null) {
                continue;
            }

            const level = surface.top + surface.contour[bucket] - surface.heights[bucket];
            if (prev_bottom <= level && flake.y + flake.r > level && Math.random() < SNOW_STICK_CHANCE) {
                surface.heights[bucket] += flake.r * 0.5;
                surface.colours[bucket] = SNOW_COLOURS[snow_theme_name][flake.colour];
                snow_settle(surface, bucket);
                snow_flakes[n] = snow_new_flake(false);
                break;
            }
        }

        if (flake.y - flake.r > height) {
            snow_flakes[n] = snow_new_flake(false);
        }
    }
}


function snow_draw(surfaces) {
    snow_ctx.clearRect(0, 0, snow_canvas.width, snow_canvas.height);

    // one path per colour, so christmas still needs a single fill()
    const paths = {};
    function path(colour) {
        if (!paths[colour]) {
            paths[colour] = new Path2D();
        }
        return paths[colour];
    }

    // one rectangle per bucket, from the top of the snow down to the letter
    for (const surface of surfaces) {
        for (let b = 0; b < surface.contour.length; b++) {
            if (surface.contour[b] === null || surface.heights[b] <= 0) {
                continue;
            }
            path(surface.colours[b]).rect(
                surface.left + b * SNOW_BUCKET,
                surface.top + surface.contour[b] - surface.heights[b],
                SNOW_BUCKET,
                surface.heights[b],
            );
        }
    }

    for (const flake of snow_flakes) {
        const p = path(SNOW_COLOURS[snow_theme_name][flake.colour]);
        p.moveTo(flake.x + flake.r, flake.y);
        p.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
    }

    for (const colour in paths) {
        snow_ctx.fillStyle = colour;
        snow_ctx.fill(paths[colour]);
    }
}


function snow_frame() {
    if (!snow_canvas) {
        return;
    }

    const surfaces = snow_surfaces();
    snow_update(surfaces);
    snow_draw(surfaces);
    window.requestAnimationFrame(snow_frame);
}


function snow_resize() {
    snow_canvas.width = window.innerWidth;
    snow_canvas.height = window.innerHeight;
}


function snow_enable() {
    snow_canvas = make_element('canvas');
    snow_canvas.id = 'snow';
    snow_ctx = snow_canvas.getContext('2d');
    document.body.append(snow_canvas);
    snow_resize();
    window.addEventListener('resize', snow_resize);

    snow_flakes = [];
    for (let n = 0; n < SNOW_FLAKES; n++) {
        snow_flakes.push(snow_new_flake(true));
    }
    window.requestAnimationFrame(snow_frame);
}


function snow_disable() {
    window.removeEventListener('resize', snow_resize);
    snow_canvas.remove();
    snow_canvas = null;
    snow_piles = {};
}


// displays run for weeks without a reload, so start, stop and switch the
// theme while the page is open. themes can last just one day.
function snow_check_theme() {
    const theme = snow_theme();
    if (theme == snow_theme_name) {
        return;
    }

    console.info('snow theme changes from ' + snow_theme_name + ' to ' + theme);
    const previous = snow_theme_name;
    snow_theme_name = theme;
    if (!theme) {
        snow_disable();
    } else if (!previous) {
        snow_enable();
    } else {
        // flakes take colours from the new palette, piles keep theirs
        for (const flake of snow_flakes) {
            flake.colour = flake.colour % SNOW_COLOURS[theme].length;
        }
    }
}


function snow_start() {
    snow_check_theme();
    window.setInterval(snow_check_theme, 60000);
}
document.addEventListener('DOMContentLoaded', snow_start);
