/* Темы оформления. Шрифты — только те, что есть в PowerPoint, Google Slides и на Windows/macOS. */
(function (global) {
  'use strict';
  const THEMES = [
    {
      id: 'academic', name: 'Академическая',
      bg: 'FFFFFF', surface: 'F1F4F9', text: '1B2333', muted: '5B6577',
      accent: '1F3A68', accent2: 'B8892D', onAccent: 'FFFFFF',
      titleFont: 'Cambria', bodyFont: 'Calibri', decor: 'side'
    },
    {
      id: 'modern', name: 'Современная',
      bg: 'FAFAF7', surface: 'FFFFFF', text: '161616', muted: '5E5E5E',
      accent: 'E4572E', accent2: '2A9D8F', onAccent: 'FFFFFF',
      titleFont: 'Arial', bodyFont: 'Arial', decor: 'band', cardLine: 'E6E3DC'
    },
    {
      id: 'night', name: 'Тёмная',
      bg: '0F1729', surface: '1A2440', text: 'EEF2FA', muted: '9AA6C2',
      accent: '4FC3F7', accent2: 'FFC857', onAccent: '0F1729',
      titleFont: 'Calibri', bodyFont: 'Calibri', decor: 'corner', dark: true
    },
    {
      id: 'minimal', name: 'Минимализм',
      bg: 'FFFFFF', surface: 'F4F4F4', text: '111111', muted: '6B6B6B',
      accent: '111111', accent2: 'D7263D', onAccent: 'FFFFFF',
      titleFont: 'Arial', bodyFont: 'Arial', decor: 'line'
    },
    {
      id: 'nature', name: 'Природная',
      bg: 'F6F8F2', surface: 'FFFFFF', text: '1E2B1F', muted: '5C6B5D',
      accent: '2F6B3F', accent2: 'C9A227', onAccent: 'FFFFFF',
      titleFont: 'Cambria', bodyFont: 'Calibri', decor: 'corner', cardLine: 'DDE5D6'
    },
    {
      id: 'violet', name: 'Фиолетовая',
      bg: 'FFFFFF', surface: 'F4F1FB', text: '1D1530', muted: '645C78',
      accent: '5B3CC4', accent2: 'F25F5C', onAccent: 'FFFFFF',
      titleFont: 'Calibri', bodyFont: 'Calibri', decor: 'band'
    }
  ];
  global.DeckThemes = THEMES;
})(typeof window !== 'undefined' ? window : globalThis);
