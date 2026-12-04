// christmas theme: snow falling from the top, piling up on the event titles

SNOW_FLAKES = 100;
SNOW_BUCKET = 2; // px of title width per pile height bucket
SNOW_SLOPE = 2; // px height difference between buckets before snow slides off
SNOW_SLOT_RADIUS = 2; // buckets, gaps between letters up to about 2 * radius buckets wide count as slots
SNOW_SLOT_DEPTH = 12; // px, how much deeper than its surroundings a slot has to be
SNOW_STICK_CHANCE = 0.25; // chance of a flake resting on a title instead of passing through

snow_canvas = null;
snow_ctx = null;
snow_flakes = [];
snow_piles = {};


function snow_season() {
    const now = new Date();
    return now.getMonth() == 11 && now.getDate() <= 26;
}


function snow_new_flake(anywhere) {
    const r = 1.5 + Math.random() * 2.5;
    return {
        x: Math.random() * snow_canvas.width,
        y: anywhere ? Math.random() * snow_canvas.height : -r,
        r: r,
        speed: 0.4 + r * 0.3,
        phase: Math.random() * Math.PI * 2,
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
                    pile = {contour: contour, heights: new Float32Array(contour.length)};
                }
                piles[key] = pile;
                surfaces.push({
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    contour: pile.contour,
                    heights: pile.heights,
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
// sliding off the edge of a letter is lost.
function snow_settle(surface, i) {
    const contour = surface.contour;
    const heights = surface.heights;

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
    snow_ctx.fillStyle = '#FFFFFF';

    snow_ctx.beginPath();
    for (const surface of surfaces) {
        // one shape per letter, from the top of the snow down to the letter
        let start = null;
        for (let b = 0; b <= surface.contour.length; b++) {
            if (b < surface.contour.length && surface.contour[b] !== null) {
                if (start === null) {
                    start = b;
                }
                continue;
            }
            if (start === null) {
                continue;
            }

            snow_ctx.moveTo(surface.left + start * SNOW_BUCKET, surface.top + surface.contour[start]);
            for (let s = start; s < b; s++) {
                const x = surface.left + s * SNOW_BUCKET;
                const y = surface.top + surface.contour[s] - surface.heights[s];
                snow_ctx.lineTo(x, y);
                snow_ctx.lineTo(x + SNOW_BUCKET, y);
            }
            for (let s = b - 1; s >= start; s--) {
                const x = surface.left + s * SNOW_BUCKET;
                const y = surface.top + surface.contour[s];
                snow_ctx.lineTo(x + SNOW_BUCKET, y);
                snow_ctx.lineTo(x, y);
            }
            snow_ctx.closePath();
            start = null;
        }
    }
    snow_ctx.fill();

    snow_ctx.beginPath();
    for (const flake of snow_flakes) {
        snow_ctx.moveTo(flake.x + flake.r, flake.y);
        snow_ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
    }
    snow_ctx.fill();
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


function snow_start() {
    if (!snow_season()) {
        return;
    }

    snow_canvas = make_element('canvas');
    snow_canvas.id = 'snow';
    snow_ctx = snow_canvas.getContext('2d');
    document.body.append(snow_canvas);
    snow_resize();
    window.addEventListener('resize', snow_resize);

    for (let n = 0; n < SNOW_FLAKES; n++) {
        snow_flakes.push(snow_new_flake(true));
    }
    window.requestAnimationFrame(snow_frame);

    // displays run for weeks, stop the snow once christmas is over
    const season_check = window.setInterval(function() {
        if (snow_season()) {
            return;
        }
        console.info('christmas is over, stopping snow');
        window.clearInterval(season_check);
        window.removeEventListener('resize', snow_resize);
        snow_canvas.remove();
        snow_canvas = null;
    }, 3600000);
}
document.addEventListener('DOMContentLoaded', snow_start);
