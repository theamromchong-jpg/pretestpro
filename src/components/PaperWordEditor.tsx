import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type {
  KhmerFontId,
  PaperStyle,
  WordAlign,
  WordListType,
  WordParagraphBlock,
} from '../types/exam';
import { clampFontSize, getKhmerFontCss } from '../utils/paperElements';
import {
  DEFAULT_WORD_LINE_HEIGHT,
  getWordPageInsets,
  matchKhmerFontIdFromCss,
  normalizeCssColorToHex,
  parseDomToWordBlocks,
  populateRootFromWordBlocks,
  wordBlocksHaveContent,
  type WordStyleDefaults,
} from '../utils/wordDocument';

export interface WordSelectionState {
  fontFamily: KhmerFontId;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: WordAlign;
  lineHeight: number;
  listType: WordListType;
  indent: number;
}

export interface PaperWordEditorHandle {
  focus: () => void;
  applyInlineStyle: (
    patch: {
      fontFamily?: KhmerFontId;
      fontSize?: number;
      color?: string;
      bold?: boolean;
      italic?: boolean;
      underline?: boolean;
    },
    options?: { focusEditor?: boolean }
  ) => void;
  applyBlockFormat: (patch: {
    align?: WordAlign;
    lineHeight?: number;
    listType?: WordListType;
    indentDelta?: number;
  }) => void;
}

interface PaperWordEditorProps {
  sheetKey: string;
  blocks: WordParagraphBlock[];
  paperStyle: PaperStyle;
  paperWidth: number;
  active: boolean;
  defaults: WordStyleDefaults;
  onChangeBlocks: (next: WordParagraphBlock[]) => void;
  onSelectionStateChange?: (state: WordSelectionState) => void;
}

export const PaperWordEditor = forwardRef<PaperWordEditorHandle, PaperWordEditorProps>(
  (
    {
      sheetKey,
      blocks,
      paperStyle,
      paperWidth,
      active,
      defaults,
      onChangeBlocks,
      onSelectionStateChange,
    },
    ref
  ) => {
    const editorRef = useRef<HTMLDivElement | null>(null);
    const savedRangeRef = useRef<Range | null>(null);
    const isComposingRef = useRef<boolean>(false);
    const lastLoadedSignatureRef = useRef<string>('');
    const internalUpdateRef = useRef<boolean>(false);
    const [focused, setFocused] = useState<boolean>(false);

    const insets = getWordPageInsets(paperStyle, paperWidth);
    const hasContent = wordBlocksHaveContent(blocks);

    // Populate DOM when switching sheets or external updates (e.g. Clear/Restore)
    useEffect(() => {
      const root = editorRef.current;
      if (!root) return;
      if (internalUpdateRef.current) {
        internalUpdateRef.current = false;
        return;
      }
      const sig = `${sheetKey}::${blocks.length}::${JSON.stringify(blocks)}`;
      if (lastLoadedSignatureRef.current === sig) return;
      lastLoadedSignatureRef.current = sig;
      populateRootFromWordBlocks(root, blocks, defaults);
    }, [sheetKey, blocks, defaults]);

    const saveCurrentSelection = useCallback(() => {
      const root = editorRef.current;
      const sel = window.getSelection();
      if (!root || !sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (root.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    }, []);

    const restoreSelection = useCallback((focusEditor = true): Selection | null => {
      const root = editorRef.current;
      if (!root) return null;
      if (focusEditor) {
        root.focus({ preventScroll: true });
      }
      const sel = window.getSelection();
      if (!sel) return null;
      if (
        savedRangeRef.current &&
        root.contains(savedRangeRef.current.commonAncestorContainer)
      ) {
        if (focusEditor || document.activeElement === root) {
          sel.removeAllRanges();
          sel.addRange(savedRangeRef.current);
        }
      } else if (
        focusEditor &&
        (sel.rangeCount === 0 || !root.contains(sel.anchorNode))
      ) {
        const range = document.createRange();
        range.selectNodeContents(root);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
        savedRangeRef.current = range.cloneRange();
      }
      return sel;
    }, []);

    const syncFromDom = useCallback(() => {
      const root = editorRef.current;
      if (!root) return;
      const next = parseDomToWordBlocks(root, defaults);
      internalUpdateRef.current = true;
      lastLoadedSignatureRef.current = `${sheetKey}::${next.length}::${JSON.stringify(next)}`;
      onChangeBlocks(next);
    }, [sheetKey, defaults, onChangeBlocks]);

    const inspectSelectionState = useCallback(() => {
      const root = editorRef.current;
      if (!root) return;
      const sel = window.getSelection();
      const activeNode =
        sel && sel.rangeCount > 0 && root.contains(sel.anchorNode)
          ? sel.anchorNode
          : savedRangeRef.current && root.contains(savedRangeRef.current.startContainer)
            ? savedRangeRef.current.startContainer
            : null;
      if (!activeNode) return;

      let el: HTMLElement | null =
        activeNode.nodeType === 1
          ? (activeNode as HTMLElement)
          : activeNode.parentElement || null;

      let spanEl: HTMLElement | null = null;
      let blockEl: HTMLElement | null = null;
      while (el && el !== root) {
        const tag = el.tagName.toLowerCase();
        if (!spanEl && (tag === 'span' || tag === 'b' || tag === 'i' || tag === 'u' || tag === 'strong' || tag === 'em')) {
          spanEl = el;
        }
        if (!blockEl && (tag === 'p' || tag === 'li' || tag === 'div')) {
          blockEl = el;
        }
        el = el.parentElement;
      }

      const targetInline = spanEl || blockEl || root;
      const computed = window.getComputedStyle(targetInline);
      const fontId =
        matchKhmerFontIdFromCss(
          targetInline.dataset.fontId || targetInline.style.fontFamily || computed.fontFamily
        ) || defaults.fontFamily;
      const px = parseFloat(targetInline.style.fontSize || computed.fontSize || String(defaults.fontSize));
      const bold =
        targetInline.style.fontWeight === '700' ||
        targetInline.style.fontWeight === 'bold' ||
        Number(computed.fontWeight) >= 600;
      const italic =
        targetInline.style.fontStyle === 'italic' || computed.fontStyle === 'italic';
      const underline =
        targetInline.style.textDecoration.includes('underline') ||
        computed.textDecorationLine.includes('underline');

      const alignRaw = (blockEl?.style.textAlign || 'left').toLowerCase();
      const align: WordAlign =
        alignRaw === 'center' || alignRaw === 'right' || alignRaw === 'justify'
          ? alignRaw
          : 'left';
      const lhRaw = parseFloat(blockEl?.style.lineHeight || '');
      const lineHeight =
        Number.isFinite(lhRaw) && lhRaw >= 1 && lhRaw <= 3
          ? lhRaw
          : DEFAULT_WORD_LINE_HEIGHT;
      const parentListTag = blockEl?.parentElement?.tagName.toLowerCase();
      const listType: WordListType =
        parentListTag === 'ol'
          ? 'number'
          : parentListTag === 'ul'
            ? 'bullet'
            : blockEl?.dataset.listType === 'number'
              ? 'number'
              : blockEl?.dataset.listType === 'bullet'
                ? 'bullet'
                : 'none';
      const indent = Math.max(0, Math.min(4, parseInt(blockEl?.dataset.indent || '0', 10) || 0));

      onSelectionStateChange?.({
        fontFamily: fontId,
        fontSize: clampFontSize(px),
        color: normalizeCssColorToHex(targetInline.style.color, defaults.color),
        bold,
        italic,
        underline,
        align,
        lineHeight,
        listType,
        indent,
      });
    }, [defaults, onSelectionStateChange]);

    useEffect(() => {
      if (!active) return;
      const onSelChange = () => {
        saveCurrentSelection();
        inspectSelectionState();
      };
      document.addEventListener('selectionchange', onSelChange);
      return () => document.removeEventListener('selectionchange', onSelChange);
    }, [active, saveCurrentSelection, inspectSelectionState]);

    const getBlockElementsInSelection = (root: HTMLElement, sel: Selection): HTMLElement[] => {
      const allBlocks = Array.from(root.querySelectorAll('p, li, div')) as HTMLElement[];
      const topBlocks = allBlocks.filter(
        (el) => el.parentElement === root || el.parentElement?.parentElement === root
      );
      if (topBlocks.length === 0) return [];
      const range = sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
      if (!range) return [topBlocks[0]];

      const matched = topBlocks.filter((blk) => {
        try {
          return range.intersectsNode(blk);
        } catch {
          return false;
        }
      });
      return matched.length > 0 ? matched : [topBlocks[0]];
    };

    useImperativeHandle(
      ref,
      () => ({
        focus: () => {
          restoreSelection();
        },
        applyInlineStyle: (patch, options) => {
          const root = editorRef.current;
          if (!root) return;
          const focusEditor = options?.focusEditor !== false;
          const sel = restoreSelection(focusEditor);
          const range =
            sel && sel.rangeCount > 0 && root.contains(sel.anchorNode)
              ? sel.getRangeAt(0)
              : savedRangeRef.current && root.contains(savedRangeRef.current.commonAncestorContainer)
                ? savedRangeRef.current
                : null;
          if (!range) return;
          if (!range.collapsed) {
            const span = document.createElement('span');
            if (patch.fontFamily) {
              span.dataset.fontId = patch.fontFamily;
              span.style.fontFamily = getKhmerFontCss(patch.fontFamily);
            }
            if (patch.fontSize !== undefined) {
              span.style.fontSize = `${clampFontSize(patch.fontSize)}px`;
            }
            if (patch.color) {
              span.style.color = patch.color;
            }
            if (patch.bold !== undefined) {
              span.style.fontWeight = patch.bold ? '700' : '400';
            }
            if (patch.italic !== undefined) {
              span.style.fontStyle = patch.italic ? 'italic' : 'normal';
            }
            if (patch.underline !== undefined) {
              span.style.textDecoration = patch.underline ? 'underline' : 'none';
            }
            const extracted = range.extractContents();
            // Clear overriding inline styles on nested spans for the changed attributes
            extracted.querySelectorAll('span, b, strong, i, em, u').forEach((child) => {
              const c = child as HTMLElement;
              if (patch.fontFamily) {
                delete c.dataset.fontId;
                c.style.fontFamily = '';
              }
              if (patch.fontSize !== undefined) c.style.fontSize = '';
              if (patch.color) c.style.color = '';
              if (patch.bold !== undefined) c.style.fontWeight = '';
              if (patch.italic !== undefined) c.style.fontStyle = '';
              if (patch.underline !== undefined) c.style.textDecoration = '';
            });
            span.appendChild(extracted);
            range.insertNode(span);
            const nextRange = document.createRange();
            nextRange.selectNodeContents(span);
            if (sel && (focusEditor || document.activeElement === root)) {
              sel.removeAllRanges();
              sel.addRange(nextRange);
            }
            savedRangeRef.current = nextRange.cloneRange();
          } else {
            // Apply to active span or create typing span at caret
            let curEl: HTMLElement | null =
              range.startContainer.nodeType === 1
                ? (range.startContainer as HTMLElement)
                : range.startContainer.parentElement || null;
            while (curEl && curEl !== root && curEl.tagName.toLowerCase() !== 'span') {
              curEl = curEl.parentElement;
            }
            const targetSpan =
              curEl && curEl !== root && curEl.tagName.toLowerCase() === 'span'
                ? curEl
                : null;

            if (
              targetSpan &&
              (targetSpan.textContent || '').replace(/\u200B/g, '').length === 0
            ) {
              if (patch.fontFamily) {
                targetSpan.dataset.fontId = patch.fontFamily;
                targetSpan.style.fontFamily = getKhmerFontCss(patch.fontFamily);
              }
              if (patch.fontSize !== undefined) {
                targetSpan.style.fontSize = `${clampFontSize(patch.fontSize)}px`;
              }
              if (patch.color) targetSpan.style.color = patch.color;
              if (patch.bold !== undefined) {
                targetSpan.style.fontWeight = patch.bold ? '700' : '400';
              }
              if (patch.italic !== undefined) {
                targetSpan.style.fontStyle = patch.italic ? 'italic' : 'normal';
              }
              if (patch.underline !== undefined) {
                targetSpan.style.textDecoration = patch.underline ? 'underline' : 'none';
              }
            } else {
              const span = document.createElement('span');
              const fid = patch.fontFamily || defaults.fontFamily;
              span.dataset.fontId = fid;
              span.style.fontFamily = getKhmerFontCss(fid);
              span.style.fontSize = `${clampFontSize(patch.fontSize ?? defaults.fontSize)}px`;
              span.style.color = patch.color || defaults.color;
              if (patch.bold) span.style.fontWeight = '700';
              if (patch.italic) span.style.fontStyle = 'italic';
              if (patch.underline) span.style.textDecoration = 'underline';
              const zw = document.createTextNode('\u200B');
              span.appendChild(zw);
              range.insertNode(span);
              const nextRange = document.createRange();
              nextRange.setStart(zw, 1);
              nextRange.collapse(true);
              if (sel && (focusEditor || document.activeElement === root)) {
                sel.removeAllRanges();
                sel.addRange(nextRange);
              }
              savedRangeRef.current = nextRange.cloneRange();
            }
          }

          syncFromDom();
          inspectSelectionState();
        },
        applyBlockFormat: (patch) => {
          const root = editorRef.current;
          if (!root) return;
          const sel = restoreSelection();
          if (!sel) return;
          const targetBlocks = getBlockElementsInSelection(root, sel);
          if (targetBlocks.length === 0) return;

          if (patch.align) {
            for (const blk of targetBlocks) {
              blk.style.textAlign = patch.align;
              if (blk.tagName.toLowerCase() === 'li') {
                blk.style.listStylePosition =
                  patch.align === 'center' || patch.align === 'right' ? 'inside' : 'outside';
              }
            }
          }
          if (patch.lineHeight !== undefined) {
            for (const blk of targetBlocks) {
              blk.style.lineHeight = String(patch.lineHeight);
            }
          }
          if (patch.indentDelta !== undefined) {
            for (const blk of targetBlocks) {
              const cur = parseInt(blk.dataset.indent || '0', 10) || 0;
              const next = Math.max(0, Math.min(4, cur + patch.indentDelta));
              blk.dataset.indent = String(next);
              if (blk.tagName.toLowerCase() !== 'li') {
                blk.style.marginLeft = next > 0 ? `${next * 28}px` : '0px';
              } else if (blk.parentElement) {
                blk.parentElement.style.paddingLeft = `${26 + next * 24}px`;
              }
            }
          }

          if (patch.listType !== undefined) {
            const parsed = parseDomToWordBlocks(root, defaults);
            const targetIds = new Set(targetBlocks.map((b) => b.dataset.blockId));
            const updated = parsed.map((blk, idx) => {
              if (targetIds.has(blk.id) || (targetIds.size === 0 && idx === 0)) {
                const nextType: WordListType =
                  blk.listType === patch.listType ? 'none' : patch.listType!;
                return { ...blk, listType: nextType };
              }
              return blk;
            });
            populateRootFromWordBlocks(root, updated, defaults);
            internalUpdateRef.current = true;
            lastLoadedSignatureRef.current = `${sheetKey}::${updated.length}::${JSON.stringify(updated)}`;
            onChangeBlocks(updated);
            // Put caret back at first matched block
            const firstTargetId = targetBlocks[0]?.dataset.blockId;
            const newNode = firstTargetId
              ? root.querySelector(`[data-block-id="${firstTargetId}"]`)
              : root.firstElementChild;
            if (newNode) {
              const r = document.createRange();
              r.selectNodeContents(newNode);
              r.collapse(false);
              sel.removeAllRanges();
              sel.addRange(r);
              savedRangeRef.current = r.cloneRange();
            }
            inspectSelectionState();
            return;
          }

          syncFromDom();
          inspectSelectionState();
        },
      }),
      [defaults, inspectSelectionState, onChangeBlocks, restoreSelection, sheetKey, syncFromDom]
    );

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!active) return;
      if (e.key === 'Tab') {
        e.preventDefault();
        const root = editorRef.current;
        const sel = window.getSelection();
        if (!root || !sel) return;
        const targetBlocks = getBlockElementsInSelection(root, sel);
        const delta = e.shiftKey ? -1 : 1;
        for (const blk of targetBlocks) {
          const cur = parseInt(blk.dataset.indent || '0', 10) || 0;
          const next = Math.max(0, Math.min(4, cur + delta));
          blk.dataset.indent = String(next);
          if (blk.tagName.toLowerCase() !== 'li') {
            blk.style.marginLeft = next > 0 ? `${next * 28}px` : '0px';
          }
        }
        syncFromDom();
        inspectSelectionState();
      }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
      if (!active) return;
      // Plain text paste keeps styling clean inside Word document surface
      const plain = e.clipboardData?.getData('text/plain');
      if (plain !== undefined) {
        e.preventDefault();
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const lines = plain.split(/\r?\n/);
        if (lines.length === 1) {
          const tn = document.createTextNode(lines[0]);
          range.insertNode(tn);
          range.setStartAfter(tn);
          range.collapse(true);
        } else {
          const frag = document.createDocumentFragment();
          lines.forEach((line, idx) => {
            if (idx > 0) frag.appendChild(document.createElement('br'));
            frag.appendChild(document.createTextNode(line));
          });
          range.insertNode(frag);
          range.collapse(false);
        }
        sel.removeAllRanges();
        sel.addRange(range);
        syncFromDom();
      }
    };

    return (
      <div
        data-testid="paper-word-layer"
        style={{
          top: insets.top,
          right: insets.right,
          bottom: insets.bottom,
          left: insets.left,
          touchAction: active ? 'manipulation' : 'none',
        }}
        className={`absolute ${
          active ? 'z-25 pointer-events-auto' : 'z-15 pointer-events-none'
        }`}
      >
        {/* Subtle MS Word margin corner marks when actively typing */}
        {active && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-2 border border-dashed border-indigo-400/45 rounded-lg"
          />
        )}

        {active && !hasContent && (
          <div
            aria-hidden="true"
            style={{
              fontFamily: getKhmerFontCss(defaults.fontFamily),
              fontSize: `${clampFontSize(defaults.fontSize)}px`,
            }}
            className="pointer-events-none absolute top-0 left-0 text-slate-400/75 select-none leading-relaxed"
          >
            {focused
              ? 'ចាប់ផ្តើមវាយអក្សរលើក្រដាសដូច Word...'
              : 'ចុចលើផ្ទៃក្រដាស ដើម្បីសរសេរ Keyboard ដូច Word'}
          </div>
        )}

        <div
          ref={editorRef}
          role="textbox"
          aria-multiline="true"
          aria-label="ផ្ទៃសរសេរ Keyboard ដូច Word លើក្រដាស"
          contentEditable={active}
          suppressContentEditableWarning
          spellCheck={false}
          onFocus={() => {
            setFocused(true);
            saveCurrentSelection();
            inspectSelectionState();
          }}
          onBlur={() => {
            setFocused(false);
            saveCurrentSelection();
            syncFromDom();
          }}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={() => {
            isComposingRef.current = false;
            syncFromDom();
            inspectSelectionState();
          }}
          onInput={() => {
            if (isComposingRef.current) return;
            syncFromDom();
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          style={{
            fontFamily: getKhmerFontCss(defaults.fontFamily),
            fontSize: `${clampFontSize(defaults.fontSize)}px`,
            color: defaults.color,
            lineHeight: DEFAULT_WORD_LINE_HEIGHT,
          }}
          className={`w-full h-full outline-none overflow-y-auto break-words ${
            active ? 'cursor-text' : 'select-none'
          }`}
        />
      </div>
    );
  }
);

PaperWordEditor.displayName = 'PaperWordEditor';
