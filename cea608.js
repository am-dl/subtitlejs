const ROWS = [11, 0, 1, 2, 3, 4, 12, 13, 14, 15, 5, 6, 7, 8, 9, 10];
const BASIC = { 42: 'á', 92: 'é', 94: 'í', 95: 'ó', 96: 'ú', 123: 'ç', 124: '÷', 125: 'Ñ', 126: 'ñ', 127: '■' };
const SPECIAL = Array.from('®°½¿™¢£♪à èâêîôû');
const EXTENDED = [Array.from('ÁÉÓÚÜü‘¡*’—©℠•“”ÀÂÇÈÊËëÎÏïÔÙùÛ«»'), Array.from('ÃãÍÌìÒòÕõ{}\\^_|~ÄäÖöß¥¤│ÅåØø┌┐└┘')];
const screen = () => Array.from({ length: 15 }, () => Array(32).fill(' '));
const formatted = s => s.map(row => row.join('').trim()).filter(Boolean).join('\n');

export class Caption608 {
    constructor() {
        this.visible = screen(); this.hidden = screen(); this.mode = 'pop';
        this.row = 14; this.column = 0; this.channel = 1; this.rows = 2;
        this.last = null; this.start = 0; this.cues = []; this.paintStart = null;
    }
    emit(time) {
        const content = formatted(this.visible);
        if (content && time > this.start) this.cues.push({ start: Math.max(0, Math.round(this.start)), end: Math.max(0, Math.round(time) - 1), text: content });
        if (this.cues.length > 10000) throw new Error('Too many captions');
        this.start = time;
    }
    write(char, time) {
        if (this.channel !== 1 || this.mode === 'text') return;
        const target = this.mode === 'pop' ? this.hidden : this.visible;
        target[this.row][this.column] = char;
        this.column = Math.min(31, this.column + 1);
        if (this.mode !== 'pop' && this.paintStart === null) { this.paintStart = time; this.start = time; }
    }
    pair(a, b, time) {
        a &= 127; b &= 127;
        if (!(a || b)) return;
        if (a >= 16 && a <= 31) {
            const pair = a * 128 + b;
            if (this.last === pair) { this.last = null; return; }
            this.last = pair;
            this.channel = a & 8 ? 2 : 1;
            if (this.channel !== 1) return;
            a &= 23;
            if (b >= 64) {
                const row = ROWS[((a & 7) << 1) | ((b >> 5) & 1)];
                if (!row) return;
                this.row = row - 1;
                this.column = b & 16 ? ((b >> 1) & 7) * 4 : 0;
                return;
            }
            if (a === 17 && b >= 48 && b <= 63) { this.write(SPECIAL[b - 48], time); return; }
            if ((a === 18 || a === 19) && b >= 32 && b <= 63) {
                this.column = Math.max(0, this.column - 1);
                this.write(EXTENDED[a - 18][b - 32], time); return;
            }
            if (a === 17 && b >= 32 && b <= 47) { this.write(' ', time); return; }
            if (a === 23 && b >= 33 && b <= 35) { this.column = Math.min(31, this.column + b - 32); return; }
            if ((a !== 20 && a !== 21) || b < 32 || b > 47) return;
            const target = () => this.mode === 'pop' ? this.hidden : this.visible;
            switch (b) {
                case 32: this.mode = 'pop'; break;
                case 33: this.column = Math.max(0, this.column - 1); target()[this.row][this.column] = ' '; break;
                case 36: target()[this.row].fill(' ', this.column); break;
                case 37: case 38: case 39:
                    if (this.mode !== 'roll') { this.emit(time); this.visible = screen(); this.row = 14; this.column = 0; this.paintStart = null; }
                    this.hidden = screen(); this.mode = 'roll'; this.rows = b - 35; break;
                case 41: this.mode = 'paint'; break;
                case 42: case 43: this.mode = 'text'; break;
                case 44: this.emit(time); this.visible = screen(); this.paintStart = null; break;
                case 45:
                    if (this.mode === 'roll') {
                        this.emit(time);
                        const begin = Math.max(0, this.row - this.rows + 1);
                        for (let row = begin; row < this.row; row++) this.visible[row] = this.visible[row + 1].slice();
                        this.visible[this.row] = Array(32).fill(' '); this.column = 0;
                    } else if (this.mode === 'pop') { this.row = Math.min(14, this.row + 1); this.column = 0; }
                    break;
                case 46: this.hidden = screen(); break;
                case 47:
                    this.emit(time); [this.visible, this.hidden] = [this.hidden, this.visible];
                    this.row = 0; this.column = 0; this.mode = 'pop'; this.paintStart = null; break;
            }
        } else {
            this.last = null;
            if (a >= 32) {
                this.write(BASIC[a] || String.fromCharCode(a), time);
                if (b >= 32) this.write(BASIC[b] || String.fromCharCode(b), time);
            }
        }
    }
    finish(time) { this.emit(time); return this.cues; }
}
