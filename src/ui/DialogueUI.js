// Cinematic alien diplomacy comms console with typewriter effect, species voice blips,
// attitude readout, safe portrait fallbacks for all 13 characters, and branching narrative choices.

import { CHARACTERS, getDialogueTree } from '../data/story.js';
import { FACTIONS } from '../data/ships.js';

const PORTRAIT_FALLBACKS = {
  human: 'assets/portrait_hayes.webp',
  urquan: 'assets/portrait_urquan.webp',
  kohrah: 'assets/portrait_kohrah.webp',
  chenjesu: 'assets/portrait_chenjesu.webp',
  chmmr: 'assets/portrait_chenjesu.webp',
  spathi: 'assets/portrait_spathi.webp',
  yehat: 'assets/portrait_yehat.webp',
  pkunk: 'assets/portrait_yehat.webp',
  melnorme: 'assets/portrait_spathi.webp',
  orz: 'assets/portrait_chenjesu.webp',
  mycon: 'assets/portrait_kohrah.webp',
  ilwrath: 'assets/portrait_urquan.webp',
  precursor: 'assets/portrait_chenjesu.webp',
  neutral: 'assets/portrait_hayes.webp',
};

export class DialogueUI {
  constructor(audio, onEffect, onAction) {
    this.audio = audio;
    this.onEffect = onEffect;
    this.onAction = onAction;
    this.root = document.getElementById('view-dialogue');
    this.portraitEl = document.getElementById('dlg-portrait');
    this.portraitPane = this.portraitEl?.closest('.comms-portrait-pane') || null;
    this.nameEl = document.getElementById('dlg-name');
    this.titleEl = document.getElementById('dlg-title');
    this.attEl = document.getElementById('dlg-attitude');
    this.bodyEl = document.getElementById('dlg-body');
    this.choicesEl = document.getElementById('dlg-choices');

    this.char = null;
    this.state = null;
    this.tree = null;
    this.typingTimer = null;
    this.fullText = '';
    this.charIdx = 0;

    this.bodyEl?.addEventListener('click', () => this.finishTyping());
    this.portraitEl?.addEventListener('error', () => {
      if (this.portraitEl.dataset.fallbackApplied === '1') return;
      this.portraitEl.dataset.fallbackApplied = '1';
      const fac = this.char?.faction || 'neutral';
      const fallback = PORTRAIT_FALLBACKS[fac] || 'assets/portrait_hayes.webp';
      this.portraitEl.src = `./${fallback}`;
    });
  }

  isOpen() {
    return !!this.root && !this.root.classList.contains('hidden');
  }

  open(characterId, state) {
    const ch = CHARACTERS[characterId];
    if (!ch) return;
    this.char = ch;
    this.state = state;
    this.tree = getDialogueTree(characterId, state);

    const faction = FACTIONS[ch.faction] || FACTIONS.neutral || { color: '#56b8d6', name: ch.faction || 'Unknown' };
    const accent = ch.accent || faction.color || '#56b8d6';
    const portraitPath = ch.portrait || PORTRAIT_FALLBACKS[ch.faction] || 'assets/portrait_hayes.webp';

    if (this.portraitEl) {
      this.portraitEl.dataset.fallbackApplied = '';
      this.portraitEl.src = `./${portraitPath.replace(/^\.?\//, '')}`;
      this.portraitEl.alt = `${ch.name} portrait`;
      this.portraitEl.style.filter = ch.portraitFilter || '';
    }
    if (this.portraitPane) {
      this.portraitPane.style.boxShadow = `inset -2px 0 0 ${accent}55`;
    }
    if (this.nameEl) {
      this.nameEl.textContent = ch.name;
      this.nameEl.style.color = accent;
    }
    if (this.titleEl) {
      this.titleEl.textContent = ch.title || faction.name;
    }

    const att = state?.attitudes?.[ch.faction] ?? 0;
    const isAllied = state?.allies?.includes(ch.faction);
    const attText = isAllied ? 'COALITION ALLY' : att >= 40 ? 'ALLIED' : att >= 0 ? 'NEUTRAL / WARY' : 'HOSTILE';
    if (this.attEl) {
      this.attEl.textContent = `SIGNAL: LOCKED · ${attText}`;
      this.attEl.style.color = isAllied || att >= 40 ? '#5eb892' : att >= 0 ? '#e5a13b' : '#d94f3d';
      this.attEl.style.borderColor = `${accent}66`;
    }

    this.root.classList.remove('hidden');
    this.audio.setMood('diplomacy');
    try { this.audio.playFactionMotif(ch.faction); } catch { /* safe fallback */ }
    this.showNode(this.tree?.start);
  }

  close() {
    if (this.typingTimer) {
      clearInterval(this.typingTimer);
      this.typingTimer = null;
    }
    this.root?.classList.add('hidden');
  }

  showNode(nodeId) {
    const node = this.tree?.nodes?.[nodeId];
    if (!node) {
      this.close();
      if (this.onAction) this.onAction({ action: 'close' });
      return;
    }

    if (this.typingTimer) clearInterval(this.typingTimer);
    this.fullText = node.text || '';
    this.charIdx = 0;
    this.bodyEl.textContent = '';
    this.choicesEl.innerHTML = '';

    let blipTick = 0;
    this.typingTimer = setInterval(() => {
      this.charIdx += 2;
      if (this.charIdx >= this.fullText.length) {
        this.finishTyping();
      } else {
        this.bodyEl.textContent = this.fullText.slice(0, this.charIdx);
        blipTick++;
        if (blipTick % 3 === 0) {
          try { this.audio.playVoiceBlip(this.char.faction); } catch { /* safe fallback */ }
        }
      }
    }, 16);

    const visibleChoices = (node.choices || []).filter((c) => !c.condition || c.condition());
    visibleChoices.forEach((choice, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.id = `dlg-choice-${idx}`;
      btn.innerHTML = `<span class="choice-num">[${idx + 1}]</span>${choice.label}`;
      btn.addEventListener('click', () => {
        this.audio.playUI('confirm');
        if (choice.effects && this.onEffect) this.onEffect(choice.effects);
        if (choice.next) {
          this.showNode(choice.next);
        } else if (choice.action) {
          this.close();
          if (this.onAction) this.onAction(choice);
        } else {
          this.close();
          if (this.onAction) this.onAction({ action: 'close' });
        }
      });
      this.choicesEl.appendChild(btn);
    });
  }

  finishTyping() {
    if (this.typingTimer) {
      clearInterval(this.typingTimer);
      this.typingTimer = null;
    }
    if (this.bodyEl) this.bodyEl.textContent = this.fullText;
  }

  handleKey(code) {
    if (!this.isOpen()) return false;
    if (code === 'Space' || code === 'Enter') {
      if (this.typingTimer) { this.finishTyping(); return true; }
    }
    const m = /^Digit([1-9])$/.exec(code);
    if (m) {
      const idx = Number(m[1]) - 1;
      const btn = document.getElementById(`dlg-choice-${idx}`);
      if (btn) { btn.click(); return true; }
    }
    return false;
  }
}
