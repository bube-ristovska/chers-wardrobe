import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, Pressable, StyleSheet, Image, Modal, TextInput, ScrollView, FlatList,
  Alert, Animated, useWindowDimensions, KeyboardAvoidingView, Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { File, Paths } from 'expo-file-system';
import { useFonts, VT323_400Regular } from '@expo-google-fonts/vt323';

/* ───────────── look & feel ───────────── */

const F = 'VT323_400Regular';
const C = {
  navy: '#0a0f3c', blue: '#5b5cf0', blueHi: '#a3a4ff', blueLo: '#2a2b9a',
  gray: '#bdbdc8', grayHi: '#f4f4f8', grayLo: '#50505f',
  pane: '#ecebf7', paneEdge: '#9c98b8', beige: '#d9ccaf', ink: '#14143a',
  gold: '#f2c230', black: '#0b0b1e',
};

const CATS = [
  { key: 'tops', label: 'TOPS', one: 'TOP', emojis: ['👕', '👚', '🧥', '👔', '🎽', '🥼'] },
  { key: 'bottoms', label: 'BOTTOMS', one: 'BOTTOM', emojis: ['👖', '🩳', '👗'] },
  { key: 'shoes', label: 'SHOES', one: 'SHOES', emojis: ['👟', '👠', '👢', '🥿', '👡', '🩰'] },
  { key: 'extras', label: 'EXTRAS', one: 'EXTRA', emojis: ['👜', '🕶️', '🧣', '💍', '🎀', '👒', '🧢', '⌚'] },
];
const KEYS = CATS.map((c) => c.key);
const PALETTE = ['#f2c230', '#f4f1ea', '#1d1d1f', '#c8102e', '#f29bb5', '#7fb3e6',
  '#2f4f9e', '#6b8e4e', '#8b5a2b', '#bdbdc8', '#9b59b6', '#ff8c42'];
const PATTERNS = ['solid', 'plaid', 'stripe', 'dots'];

const SEED = [
  { id: 's1', cat: 'tops', name: 'Plaid blazer', color: '#f2c230', pattern: 'plaid', emoji: '🧥' },
  { id: 's2', cat: 'tops', name: 'White tee', color: '#f4f1ea', pattern: 'solid', emoji: '👕' },
  { id: 's3', cat: 'tops', name: 'Pink cardigan', color: '#f29bb5', pattern: 'solid', emoji: '👚' },
  { id: 's4', cat: 'bottoms', name: 'Pleated skirt', color: '#c8102e', pattern: 'plaid', emoji: '👗' },
  { id: 's5', cat: 'bottoms', name: 'Blue jeans', color: '#2f4f9e', pattern: 'solid', emoji: '👖' },
  { id: 's6', cat: 'bottoms', name: 'Striped shorts', color: '#7fb3e6', pattern: 'stripe', emoji: '🩳' },
  { id: 's7', cat: 'shoes', name: 'Knee boots', color: '#1d1d1f', pattern: 'solid', emoji: '👢' },
  { id: 's8', cat: 'shoes', name: 'White sneakers', color: '#f4f1ea', pattern: 'solid', emoji: '👟' },
  { id: 's9', cat: 'extras', name: 'Mini bag', color: '#c8102e', pattern: 'dots', emoji: '👜' },
  { id: 's10', cat: 'extras', name: 'Hair bow', color: '#f29bb5', pattern: 'solid', emoji: '🎀' },
];

const K_ITEMS = 'closet.items.v1';
const K_OUTFITS = 'closet.outfits.v1';

/* ───────────── helpers ───────────── */

const mod = (n, m) => ((n % m) + m) % m;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const tap = () => Haptics.selectionAsync().catch(() => {});
const getOptions = (byCat, k) =>
  k === 'extras' ? [null, ...byCat.extras] : byCat[k].length ? byCat[k] : [null];

function isDark(hex) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

async function persistImage(uri) {
  try {
    if (!File || !Paths || !uri) return uri;
    const ext = (uri.split('.').pop() || 'jpg').split('?')[0].slice(0, 4) || 'jpg';
    const dest = new File(Paths.document, `closet-${uid()}.${ext}`);
    await new File(uri).copy(dest);
    return dest.uri;
  } catch (e) {
    return uri;
  }
}
function removeImage(uri) {
  try {
    if (File && Paths && uri && uri.startsWith(Paths.document.uri)) new File(uri).delete();
  } catch (e) {}
}
function fmtDate(ts) {
  try {
    return new Date(ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase();
  } catch (e) {
    return new Date(ts).toDateString().toUpperCase();
  }
}

/* ───────────── small building blocks ───────────── */

const BText = ({ size = 20, color = C.ink, style, children, ...rest }) => (
  <Text {...rest} style={[{ fontFamily: F, fontSize: size, color, includeFontPadding: false }, style]}>
    {children}
  </Text>
);

function Bevel({ children, onPress, onLongPress, style, primary, disabled }) {
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} disabled={disabled}
      style={[styles.bevelOuter, style, disabled && { opacity: 0.45 }]}>
      {({ pressed }) => (
        <View style={[styles.bevelInner, primary && styles.bevelPrimary,
          pressed && (primary ? styles.bevelPrimaryDown : styles.bevelDown)]}>
          {children}
        </View>
      )}
    </Pressable>
  );
}

function Arrow({ dir = 'right', size = 10, color = C.ink }) {
  const tri = dir === 'right'
    ? { borderLeftWidth: size * 1.4, borderLeftColor: color }
    : { borderRightWidth: size * 1.4, borderRightColor: color };
  return (
    <View style={{ width: 0, height: 0, borderTopWidth: size, borderBottomWidth: size,
      borderTopColor: 'transparent', borderBottomColor: 'transparent', ...tri }} />
  );
}

function Swatch({ item, size }) {
  const dark = isDark(item.color);
  const line = dark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.15)';
  const accent = dark ? 'rgba(255,215,120,0.45)' : 'rgba(170,20,30,0.4)';
  const five = [0, 1, 2, 3, 4];
  return (
    <View style={{ width: size, height: size, backgroundColor: item.color, overflow: 'hidden',
      alignItems: 'center', justifyContent: 'center' }}>
      {item.pattern === 'plaid' && five.map((i) => (
        <React.Fragment key={i}>
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: `${i * 22 + 3}%`, width: '9%', backgroundColor: line }} />
          <View style={{ position: 'absolute', left: 0, right: 0, top: `${i * 22 + 3}%`, height: '9%', backgroundColor: line }} />
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: `${i * 22 + 14}%`, width: 1.5, backgroundColor: accent }} />
          <View style={{ position: 'absolute', left: 0, right: 0, top: `${i * 22 + 14}%`, height: 1.5, backgroundColor: accent }} />
        </React.Fragment>
      ))}
      {item.pattern === 'stripe' && [0, 1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: `${i * 18}%`, height: '8%', backgroundColor: line }} />
      ))}
      {item.pattern === 'dots' && [0, 1, 2, 3, 4, 5].map((r) => [0, 1, 2, 3, 4, 5].map((c) => (
        <View key={`${r}-${c}`} style={{ position: 'absolute', left: `${c * 17 + (r % 2 ? 10 : 2)}%`, top: `${r * 17 + 3}%`,
          width: Math.max(4, size * 0.05), height: Math.max(4, size * 0.05), borderRadius: 99, backgroundColor: line }} />
      )))}
      <Text style={{ fontSize: Math.max(12, size * 0.48) }}>{item.emoji}</Text>
    </View>
  );
}

function Art({ item, size }) {
  if (item.uri) {
    return <Image source={{ uri: item.uri }} style={{ width: size, height: size, backgroundColor: '#fff' }} resizeMode="cover" />;
  }
  return <Swatch item={item} size={size} />;
}

function Card({ item, size }) {
  return (
    <View style={{ width: size + 4, height: size + 4 }}>
      <View style={{ position: 'absolute', left: 5, top: 5, width: size + 4, height: size + 4, backgroundColor: 'rgba(20,20,58,0.3)' }} />
      <View style={{ borderWidth: 2, borderColor: C.black }}>
        <Art item={item} size={size} />
      </View>
    </View>
  );
}

/* ───────────── background: animal print + CRT scanlines ───────────── */

function Rosette({ x, y, s, rot }) {
  const dark = '#2b1a10';
  const blob = (l, t, w, h) => (
    <View style={{ position: 'absolute', left: s * l, top: s * t, width: s * w, height: s * h, borderRadius: s * 0.12, backgroundColor: dark }} />
  );
  return (
    <View style={{ position: 'absolute', left: x, top: y, width: s, height: s * 0.8, transform: [{ rotate: `${rot}deg` }] }}>
      <View style={{ position: 'absolute', left: s * 0.18, top: s * 0.16, width: s * 0.62, height: s * 0.46, borderRadius: s * 0.3, backgroundColor: '#c47f3e' }} />
      {blob(0.12, 0, 0.5, 0.17)}
      {blob(0.74, 0.1, 0.18, 0.42)}
      {blob(0.3, 0.6, 0.48, 0.16)}
      {blob(0, 0.22, 0.16, 0.34)}
    </View>
  );
}

const Leopard = React.memo(function Leopard({ width, height }) {
  const spots = useMemo(() => {
    let seed = 42;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const out = [];
    const cell = 62;
    let r = 0;
    for (let y = -cell / 2; y < height; y += cell * 0.75, r++) {
      for (let x = -cell / 2 + (r % 2) * (cell / 2); x < width; x += cell) {
        out.push({ k: `r${out.length}`, t: 'r', x: x + (rnd() - 0.5) * 14, y: y + (rnd() - 0.5) * 12, s: 38 + rnd() * 20, rot: Math.floor(rnd() * 360) });
        if (rnd() > 0.45) out.push({ k: `d${out.length}`, t: 'd', x: x + cell * 0.6, y: y + cell * 0.5, s: 5 + rnd() * 7 });
      }
    }
    return out;
  }, [width, height]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#e7cc9c' }]}>
      {spots.map((p) => p.t === 'r'
        ? <Rosette key={p.k} x={p.x} y={p.y} s={p.s} rot={p.rot} />
        : <View key={p.k} style={{ position: 'absolute', left: p.x, top: p.y, width: p.s, height: p.s * 0.8, borderRadius: p.s, backgroundColor: '#2b1a10' }} />)}
    </View>
  );
});

const Scanlines = React.memo(function Scanlines({ height }) {
  const n = Math.ceil(height / 4);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ height: 1, marginBottom: 3, backgroundColor: 'rgba(0,0,0,0.06)' }} />
      ))}
    </View>
  );
});

/* ───────────── outfit screen ───────────── */

function Slot({ label, info, emptyText, locked, onPrev, onNext, onLock, compact, flex }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const capH = 26;
  const s = Math.max(20, Math.min(box.w * 0.78, (box.h - capH) * 0.8));

  const pane = (
    <Pressable onPress={onNext} onLongPress={onLock} style={[styles.paneOuter, { flex: 1 }]}>
      <View style={styles.paneInner}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: capH }}
          onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {box.w > 0 && (info.item
            ? <Card item={info.item} size={s} />
            : <BText size={compact ? 17 : 20} color={C.paneEdge} style={{ textAlign: 'center' }}>{emptyText}</BText>)}
        </View>
        <View style={styles.caption}>
          <BText size={compact ? 16 : 19} color="#fff" numberOfLines={1} style={{ flex: 1 }}>
            {info.item ? info.item.name.toUpperCase() : '—'}
          </BText>
          <BText size={compact ? 16 : 19} color={C.gold}>{info.pos}/{info.total}</BText>
        </View>
        <View style={styles.slotTag}><BText size={15} color="#fff">{label}</BText></View>
        <Pressable onPress={onLock} hitSlop={10} style={[styles.lockTag, locked && styles.lockTagOn]}>
          <BText size={15} color={locked ? C.ink : '#fff'}>{locked ? 'LOCKED' : 'LOCK'}</BText>
        </Pressable>
      </View>
    </Pressable>
  );

  if (compact) {
    return (
      <View style={{ flex: 1 }}>
        {pane}
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, height: 36 }}>
          <Bevel style={{ flex: 1 }} onPress={onPrev}><Arrow dir="left" size={8} /></Bevel>
          <Bevel style={{ flex: 1 }} onPress={onNext}><Arrow dir="right" size={8} /></Bevel>
        </View>
      </View>
    );
  }
  return (
    <View style={{ flex, flexDirection: 'row', gap: 8 }}>
      <Bevel style={{ width: 44, height: 70, alignSelf: 'center' }} onPress={onPrev}><Arrow dir="left" /></Bevel>
      {pane}
      <Bevel style={{ width: 44, height: 70, alignSelf: 'center' }} onPress={onNext}><Arrow dir="right" /></Bevel>
    </View>
  );
}

function DressScreen({ byCat, idx, setIdx, locks, toggleLock, onWear }) {
  const timer = useRef(null);
  useEffect(() => () => timer.current && clearInterval(timer.current), []);

  const pick = (k) => {
    const o = getOptions(byCat, k);
    const i = mod(idx[k] ?? 0, o.length);
    return { item: o[i], pos: i + 1, total: o.length };
  };
  const step = (k, d) => { tap(); setIdx((p) => ({ ...p, [k]: (p[k] ?? 0) + d })); };

  const shuffle = () => {
    if (timer.current) return;
    let n = 0;
    timer.current = setInterval(() => {
      n += 1;
      setIdx((p) => {
        const next = { ...p };
        KEYS.forEach((k) => {
          if (locks[k]) return;
          const len = getOptions(byCat, k).length;
          if (len < 2) return;
          let r;
          do { r = Math.floor(Math.random() * len); } while (r === mod(p[k] ?? 0, len));
          next[k] = r;
        });
        return next;
      });
      tap();
      if (n >= 8) {
        clearInterval(timer.current);
        timer.current = null;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    }, 75);
  };

  const wear = () => {
    const sel = {};
    KEYS.forEach((k) => { sel[k] = pick(k).item?.id ?? null; });
    if (!KEYS.some((k) => sel[k])) {
      Alert.alert('Closet is empty', 'Add some clothes in the CLOSET tab first.');
      return;
    }
    onWear(sel);
  };

  const slot = (k, label, extra) => (
    <Slot label={label} info={pick(k)} locked={!!locks[k]}
      emptyText={k === 'extras' ? 'NO EXTRAS' : 'EMPTY\nADD IN CLOSET'}
      onPrev={() => step(k, -1)} onNext={() => step(k, 1)} onLock={() => toggleLock(k)} {...extra} />
  );

  return (
    <View style={{ flex: 1, padding: 10, gap: 8 }}>
      {slot('tops', 'TOP', { flex: 4.2 })}
      {slot('bottoms', 'BOTTOM', { flex: 3.4 })}
      <View style={{ flex: 3, flexDirection: 'row', gap: 8 }}>
        {slot('shoes', 'SHOES', { compact: true })}
        {slot('extras', 'EXTRA', { compact: true })}
      </View>
      <View style={{ height: 58, flexDirection: 'row', gap: 10 }}>
        <Bevel primary style={{ flex: 1 }} onPress={shuffle}><BText size={30} color="#fff">SHUFFLE</BText></Bevel>
        <Bevel style={{ flex: 1 }} onPress={wear}><BText size={30}>WEAR IT</BText></Bevel>
      </View>
    </View>
  );
}

/* ───────────── closet screen ───────────── */

function ClosetScreen({ byCat, cat, setCat, onAdd, onEdit }) {
  const [gw, setGw] = useState(0);
  const list = byCat[cat];
  const def = CATS.find((c) => c.key === cat);
  const pad = 12, gap = 10;
  const tile = gw ? Math.floor((gw - pad * 2 - gap * 2) / 3) : 0;

  return (
    <View style={{ flex: 1, padding: 10, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {CATS.map((c) => (
          <Bevel key={c.key} primary={c.key === cat} style={{ flex: 1, height: 42 }} onPress={() => { tap(); setCat(c.key); }}>
            <BText size={18} color={c.key === cat ? '#fff' : C.ink}>{c.label}</BText>
          </Bevel>
        ))}
      </View>
      <View style={[styles.paneOuter, { flex: 1 }]}>
        <View style={styles.paneInner} onLayout={(e) => setGw(e.nativeEvent.layout.width - 6)}>
          <View style={styles.paneHeader}>
            <BText size={19} color="#fff">{list.length} {def.label}</BText>
            <BText size={17} color={C.gold}>TAP ITEM TO EDIT</BText>
          </View>
          {tile > 0 && (
            <ScrollView contentContainerStyle={{ padding: pad, flexDirection: 'row', flexWrap: 'wrap', gap }}>
              <View style={{ width: tile }}>
                <Bevel style={{ width: tile, height: tile }} onPress={() => onAdd(cat)}>
                  <View style={{ alignItems: 'center' }}>
                    <BText size={46}>+</BText>
                    <BText size={18}>ADD</BText>
                  </View>
                </Bevel>
              </View>
              {list.map((it) => (
                <Pressable key={it.id} onPress={() => onEdit(it)} style={{ width: tile }}>
                  <View style={{ borderWidth: 2, borderColor: C.black }}>
                    <Art item={it} size={tile - 4} />
                  </View>
                  <BText size={17} numberOfLines={1} style={{ marginTop: 3 }}>{it.name.toUpperCase()}</BText>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </View>
  );
}

/* ───────────── lookbook screen ───────────── */

function LookbookScreen({ outfits, itemsById, onWearAgain, onDelete }) {
  if (!outfits.length) {
    return (
      <View style={{ flex: 1, padding: 16, justifyContent: 'center' }}>
        <View style={styles.paneOuter}>
          <View style={[styles.paneInner, { padding: 18, alignItems: 'center', gap: 6 }]}>
            <BText size={26}>NO LOOKS YET</BText>
            <BText size={19} color={C.paneEdge} style={{ textAlign: 'center' }}>
              PRESS WEAR IT ON THE OUTFIT SCREEN TO SAVE A LOOK HERE.
            </BText>
          </View>
        </View>
      </View>
    );
  }
  return (
    <FlatList
      data={outfits}
      keyExtractor={(o) => o.id}
      contentContainerStyle={{ padding: 10 }}
      ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
      renderItem={({ item: o }) => (
        <View style={styles.paneOuter}>
          <View style={styles.cardHead}>
            <BText size={20} color="#fff" style={{ flex: 1 }}>{fmtDate(o.date)}</BText>
            <Pressable onPress={() => onWearAgain(o)} hitSlop={6} style={styles.goldBtn}>
              <BText size={17}>WEAR AGAIN</BText>
            </Pressable>
            <Pressable onPress={() => onDelete(o.id)} hitSlop={10} style={{ paddingHorizontal: 6 }}>
              <BText size={22} color={C.gold}>X</BText>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', padding: 10, gap: 8, backgroundColor: C.pane }}>
            {KEYS.map((k) => {
              if (!o[k]) return null;
              const it = itemsById[o[k]];
              return (
                <View key={k} style={{ borderWidth: 2, borderColor: C.black }}>
                  {it ? <Art item={it} size={62} /> : (
                    <View style={{ width: 62, height: 62, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }}>
                      <BText size={26} color={C.paneEdge}>?</BText>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      )}
    />
  );
}

/* ───────────── add / edit window ───────────── */

function Editor({ draft, onClose, onSave, onDelete }) {
  const { height } = useWindowDimensions();
  const [d, setD] = useState(draft);
  useEffect(() => { setD(draft); }, [draft]);
  if (!d) return null;

  const def = CATS.find((c) => c.key === d.cat);
  const set = (patch) => setD((p) => ({ ...p, ...patch }));
  const setCat = (k) => {
    const nd = CATS.find((c) => c.key === k);
    set({ cat: k, emoji: nd.emojis.includes(d.emoji) ? d.emoji : nd.emojis[0] });
  };

  const pickPhoto = async (camera) => {
    const perm = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('No access', camera ? 'Allow camera access in Settings to snap your clothes.' : 'Allow photo access in Settings to add pictures.');
      return;
    }
    const opts = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets?.[0]) set({ uri: res.assets[0].uri });
  };

  const Label = ({ children }) => <BText size={19} color={C.blueLo}>{children}</BText>;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalDim}>
        <View style={styles.window}>
          <View style={styles.winTitle}>
            <BText size={22} color="#fff">{d.isNew ? 'NEW ITEM' : 'EDIT ITEM'}</BText>
            <Bevel style={{ width: 34, height: 30 }} onPress={onClose}><BText size={20}>X</BText></Bevel>
          </View>

          <ScrollView style={{ maxHeight: height * 0.62 }} contentContainerStyle={{ padding: 14, gap: 10 }} keyboardShouldPersistTaps="handled">
            <View style={{ alignItems: 'center', paddingVertical: 4 }}>
              <Card item={d} size={128} />
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Bevel style={{ flex: 1, height: 42 }} onPress={() => pickPhoto(true)}><BText size={19}>CAMERA</BText></Bevel>
              <Bevel style={{ flex: 1, height: 42 }} onPress={() => pickPhoto(false)}><BText size={19}>PHOTOS</BText></Bevel>
              {d.uri ? <Bevel style={{ flex: 1, height: 42 }} onPress={() => set({ uri: null })}><BText size={19}>NO PHOTO</BText></Bevel> : null}
            </View>

            <Label>NAME</Label>
            <TextInput value={d.name} onChangeText={(t) => set({ name: t })} placeholder="E.G. RED SWEATER"
              placeholderTextColor="#8a87a8" maxLength={40} style={styles.input} />

            <Label>TYPE</Label>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {CATS.map((c) => (
                <Bevel key={c.key} primary={c.key === d.cat} style={{ flex: 1, height: 38 }} onPress={() => setCat(c.key)}>
                  <BText size={16} color={c.key === d.cat ? '#fff' : C.ink}>{c.label}</BText>
                </Bevel>
              ))}
            </View>

            {!d.uri && (
              <>
                <Label>COLOR</Label>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {PALETTE.map((col) => (
                    <Pressable key={col} onPress={() => set({ color: col })}
                      style={{ width: 36, height: 36, backgroundColor: col, borderWidth: col === d.color ? 4 : 2,
                        borderColor: col === d.color ? C.blue : C.black }} />
                  ))}
                </View>

                <Label>PATTERN</Label>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {PATTERNS.map((p) => (
                    <Bevel key={p} primary={p === d.pattern} style={{ flex: 1, height: 38 }} onPress={() => set({ pattern: p })}>
                      <BText size={17} color={p === d.pattern ? '#fff' : C.ink}>{p.toUpperCase()}</BText>
                    </Bevel>
                  ))}
                </View>

                <Label>ICON</Label>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {def.emojis.map((em) => (
                    <Bevel key={em} primary={em === d.emoji} style={{ width: 46, height: 46 }} onPress={() => set({ emoji: em })}>
                      <Text style={{ fontSize: 22 }}>{em}</Text>
                    </Bevel>
                  ))}
                </View>
              </>
            )}
          </ScrollView>

          <View style={styles.winFooter}>
            {!d.isNew && <Bevel style={{ height: 44 }} onPress={() => onDelete(d)}><BText size={20} color="#a0101e">DELETE</BText></Bevel>}
            <View style={{ flex: 1 }} />
            <Bevel style={{ height: 44 }} onPress={onClose}><BText size={20}>CANCEL</BText></Bevel>
            <Bevel primary style={{ height: 44 }} onPress={() => onSave(d)}><BText size={20} color="#fff">SAVE</BText></Bevel>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/* ───────────── quick add: photos → pick a type ───────────── */

const CAT_ICON = { tops: '👕', bottoms: '👖', shoes: '👟', extras: '👜' };

function AddPhotos({ start, onClose, onAdd, onSwatch }) {
  const { height } = useWindowDimensions();
  const [queue, setQueue] = useState([]);
  const [i, setI] = useState(0);
  const [cat, setCat] = useState('tops');
  const [name, setName] = useState('');

  useEffect(() => {
    if (start) { setQueue([]); setI(0); setName(''); setCat(start.cat || 'tops'); }
  }, [start]);
  if (!start) return null;

  const pick = async (camera) => {
    const perm = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('No access', camera ? 'Allow camera access in Settings to snap your clothes.' : 'Allow photo access in Settings to add pictures.');
      return;
    }
    const res = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 20, quality: 0.6 });
    if (!res.canceled && res.assets?.length) {
      setQueue(res.assets.map((a) => a.uri));
      setI(0);
      setName('');
    }
  };

  const next = () => {
    if (i + 1 < queue.length) { setI(i + 1); setName(''); } else onClose();
  };
  const save = () => {
    const def = CATS.find((c) => c.key === cat);
    onAdd({ id: uid(), cat, name: name.trim() || `My ${def.one.toLowerCase()}`, uri: queue[i],
      color: PALETTE[1], pattern: 'solid', emoji: def.emojis[0] });
    tap();
    next();
  };

  const sorting = queue.length > 0;
  const last = i + 1 >= queue.length;
  const photo = Math.min(210, height * 0.27);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalDim}>
        <View style={styles.window}>
          <View style={styles.winTitle}>
            <BText size={22} color="#fff">{sorting ? `SORT IT  ${i + 1}/${queue.length}` : 'ADD CLOTHES'}</BText>
            <Bevel style={{ width: 34, height: 30 }} onPress={onClose}><BText size={20}>X</BText></Bevel>
          </View>

          {!sorting ? (
            <View style={{ padding: 16, gap: 12 }}>
              <BText size={20} color={C.blueLo} style={{ textAlign: 'center' }}>
                SNAP OR PICK PHOTOS OF YOUR CLOTHES
              </BText>
              <Bevel primary style={{ height: 64 }} onPress={() => pick(true)}>
                <Text style={{ fontSize: 24 }}>📷</Text>
                <BText size={28} color="#fff">TAKE PHOTO</BText>
              </Bevel>
              <Bevel primary style={{ height: 64 }} onPress={() => pick(false)}>
                <Text style={{ fontSize: 24 }}>🖼️</Text>
                <BText size={28} color="#fff">FROM GALLERY</BText>
              </Bevel>
              <BText size={17} color={C.paneEdge} style={{ textAlign: 'center' }}>
                TIP: YOU CAN PICK SEVERAL PHOTOS AT ONCE
              </BText>
              <Bevel style={{ height: 42 }} onPress={() => onSwatch(cat)}>
                <BText size={19}>NO PHOTO? MAKE A SWATCH</BText>
              </Bevel>
            </View>
          ) : (
            <>
              <ScrollView style={{ maxHeight: height * 0.66 }} contentContainerStyle={{ padding: 14, gap: 10 }} keyboardShouldPersistTaps="handled">
                <View style={{ alignItems: 'center', paddingVertical: 4 }}>
                  <Card item={{ uri: queue[i] }} size={photo} />
                </View>
                <BText size={22} color={C.blueLo}>WHAT IS IT?</BText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {CATS.map((c) => (
                    <Bevel key={c.key} primary={c.key === cat} style={{ width: '48%', flexGrow: 1, height: 54 }}
                      onPress={() => { tap(); setCat(c.key); }}>
                      <Text style={{ fontSize: 22 }}>{CAT_ICON[c.key]}</Text>
                      <BText size={24} color={c.key === cat ? '#fff' : C.ink}>{c.one}</BText>
                    </Bevel>
                  ))}
                </View>
                <BText size={19} color={C.blueLo}>NAME (OPTIONAL)</BText>
                <TextInput value={name} onChangeText={setName} placeholder="E.G. RED SWEATER"
                  placeholderTextColor="#8a87a8" maxLength={40} style={styles.input} />
              </ScrollView>
              <View style={styles.winFooter}>
                {queue.length > 1 && !last && <Bevel style={{ height: 44 }} onPress={next}><BText size={20}>SKIP</BText></Bevel>}
                <View style={{ flex: 1 }} />
                <Bevel primary style={{ height: 44 }} onPress={save}>
                  <BText size={20} color="#fff">{last ? 'SAVE' : 'SAVE & NEXT'}</BText>
                </Bevel>
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/* ───────────── app shell ───────────── */

const TITLES = { dress: "TODAY'S LOOK", closet: 'THE CLOSET', looks: 'LOOKBOOK' };
const TABS = [['dress', 'OUTFIT'], ['closet', 'CLOSET'], ['looks', 'LOOKBOOK']];

function Main() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [ready, setReady] = useState(false);
  const [items, setItems] = useState([]);
  const [outfits, setOutfits] = useState([]);
  const [screen, setScreen] = useState('dress');
  const [closetCat, setClosetCat] = useState('tops');
  const [idx, setIdx] = useState({ tops: 0, bottoms: 0, shoes: 0, extras: 1 });
  const [locks, setLocks] = useState({});
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(null);

  const [toastMsg, setToastMsg] = useState('');
  const toastA = useRef(new Animated.Value(0)).current;
  const toast = (msg) => {
    setToastMsg(msg);
    toastA.setValue(0);
    Animated.sequence([
      Animated.timing(toastA, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.delay(1100),
      Animated.timing(toastA, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start();
  };

  useEffect(() => {
    (async () => {
      try {
        const [a, b] = await Promise.all([AsyncStorage.getItem(K_ITEMS), AsyncStorage.getItem(K_OUTFITS)]);
        setItems(a ? JSON.parse(a) : SEED);
        setOutfits(b ? JSON.parse(b) : []);
      } catch (e) {
        setItems(SEED);
      }
      setReady(true);
    })();
  }, []);
  useEffect(() => { if (ready) AsyncStorage.setItem(K_ITEMS, JSON.stringify(items)).catch(() => {}); }, [items, ready]);
  useEffect(() => { if (ready) AsyncStorage.setItem(K_OUTFITS, JSON.stringify(outfits)).catch(() => {}); }, [outfits, ready]);

  const byCat = useMemo(() => {
    const m = {};
    KEYS.forEach((k) => { m[k] = items.filter((i) => i.cat === k); });
    return m;
  }, [items]);
  const itemsById = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items]);

  const toggleLock = (k) => { tap(); setLocks((p) => ({ ...p, [k]: !p[k] })); };

  const wear = (sel) => {
    setOutfits((p) => [{ id: uid(), date: Date.now(), ...sel }, ...p]);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    toast('SAVED TO LOOKBOOK');
  };

  const wearAgain = (o) => {
    const next = { ...idx };
    KEYS.forEach((k) => {
      const i = getOptions(byCat, k).findIndex((it) => (it?.id ?? null) === (o[k] ?? null));
      if (i >= 0) next[k] = i;
    });
    setIdx(next);
    setScreen('dress');
    tap();
  };

  const deleteOutfit = (id) => Alert.alert('Remove this look?', '', [
    { text: 'Keep', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => setOutfits((p) => p.filter((o) => o.id !== id)) },
  ]);

  const openAdd = (cat) => {
    const def = CATS.find((c) => c.key === cat);
    setEditing({ isNew: true, id: uid(), cat, name: '', color: PALETTE[0], pattern: 'solid', emoji: def.emojis[0], uri: null });
  };
  const openEdit = (it) => setEditing({ ...it, isNew: false });

  const addPhotoItem = async (item) => {
    const uri = await persistImage(item.uri);
    setItems((p) => [...p, { ...item, uri }]);
    toast(`ADDED TO ${CATS.find((c) => c.key === item.cat).label}`);
  };

  const saveItem = async (d) => {
    const { isNew, ...item } = d;
    item.name = item.name.trim() || `My ${CATS.find((c) => c.key === item.cat).one.toLowerCase()}`;
    const old = items.find((i) => i.id === item.id);
    if (item.uri && item.uri !== old?.uri) item.uri = await persistImage(item.uri);
    if (old?.uri && old.uri !== item.uri) removeImage(old.uri);
    setItems((p) => (isNew ? [...p, item] : p.map((i) => (i.id === item.id ? item : i))));
    setEditing(null);
    toast(isNew ? 'ADDED TO CLOSET' : 'SAVED');
  };

  const deleteItem = (d) => Alert.alert('Delete item?', `${d.name} will leave your closet.`, [
    { text: 'Keep', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => {
      removeImage(d.uri);
      setItems((p) => p.filter((i) => i.id !== d.id));
      setEditing(null);
    } },
  ]);

  return (
    <View style={{ flex: 1, backgroundColor: C.beige, paddingTop: insets.top + 6, paddingBottom: Math.max(insets.bottom, 6), paddingHorizontal: 8 }}>
      <StatusBar style="dark" />
      <View style={styles.crt}>
        <View style={styles.titleBar}>
          <BText size={21} color="#fff" style={styles.titleGlow}>MY CLOSET</BText>
          <View style={styles.titleBox}>
            <BText size={19} color="#fff">{TITLES[screen]}</BText>
          </View>
          <Bevel primary style={{ height: 34 }} onPress={() => setAdding({ cat: screen === 'closet' ? closetCat : 'tops' })}>
            <BText size={20} color="#fff">+ ADD</BText>
          </Bevel>
        </View>

        <View style={{ flex: 1, overflow: 'hidden' }}>
          <Leopard width={width} height={height} />
          {!ready ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <View style={styles.goldBtn}><BText size={24}>LOADING...</BText></View>
            </View>
          ) : screen === 'dress' ? (
            <DressScreen byCat={byCat} idx={idx} setIdx={setIdx} locks={locks} toggleLock={toggleLock} onWear={wear} />
          ) : screen === 'closet' ? (
            <ClosetScreen byCat={byCat} cat={closetCat} setCat={setClosetCat} onAdd={(c) => setAdding({ cat: c })} onEdit={openEdit} />
          ) : (
            <LookbookScreen outfits={outfits} itemsById={itemsById} onWearAgain={wearAgain} onDelete={deleteOutfit} />
          )}
        </View>

        <View style={styles.nav}>
          {TABS.map(([k, l]) => (
            <Pressable key={k} onPress={() => { tap(); setScreen(k); }} style={[styles.navItem, screen === k && styles.navItemOn]}>
              <BText size={21} color={screen === k ? '#fff' : '#c9cbff'}>{l}</BText>
            </Pressable>
          ))}
        </View>

        <Scanlines height={height} />

        <Animated.View pointerEvents="none" style={[styles.toast, {
          opacity: toastA,
          transform: [{ scale: toastA.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }],
        }]}>
          <BText size={24} color={C.gold}>* {toastMsg} *</BText>
        </Animated.View>
      </View>

      <View style={styles.bezelFoot}>
        <BText size={17} color="#7d6f52" style={{ letterSpacing: 2 }}>CLOSET-TRON 2000</BText>
        <View style={styles.led} />
      </View>

      <AddPhotos start={adding} onClose={() => setAdding(null)} onAdd={addPhotoItem}
        onSwatch={(c) => { setAdding(null); setTimeout(() => openAdd(c), 350); }} />
      <Editor draft={editing} onClose={() => setEditing(null)} onSave={saveItem} onDelete={deleteItem} />
    </View>
  );
}

export default function App() {
  const [loaded] = useFonts({ VT323_400Regular });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: C.beige }} />;
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

/* ───────────── styles ───────────── */

const styles = StyleSheet.create({
  crt: { flex: 1, borderRadius: 16, overflow: 'hidden', borderWidth: 4, borderColor: '#3a3428', backgroundColor: C.navy },
  titleBar: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 12, backgroundColor: C.navy, borderBottomWidth: 2, borderBottomColor: '#000' },
  titleGlow: { letterSpacing: 1, textShadowColor: C.blue, textShadowOffset: { width: 2, height: 2 }, textShadowRadius: 0 },
  titleBox: { borderWidth: 2, borderColor: C.pane, paddingHorizontal: 8, paddingVertical: 1 },

  nav: { flexDirection: 'row', backgroundColor: C.navy, padding: 6, gap: 6, borderTopWidth: 2, borderTopColor: '#000' },
  navItem: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  navItemOn: { backgroundColor: C.blue, borderTopColor: C.blueHi, borderLeftColor: C.blueHi, borderBottomColor: C.blueLo, borderRightColor: C.blueLo },

  bevelOuter: { borderWidth: 2, borderColor: C.black, backgroundColor: C.black },
  bevelInner: { flexGrow: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 10, paddingVertical: 2, backgroundColor: C.gray, borderWidth: 3,
    borderTopColor: C.grayHi, borderLeftColor: C.grayHi, borderBottomColor: C.grayLo, borderRightColor: C.grayLo },
  bevelDown: { backgroundColor: '#a9a9b6', borderTopColor: C.grayLo, borderLeftColor: C.grayLo, borderBottomColor: C.grayHi, borderRightColor: C.grayHi },
  bevelPrimary: { backgroundColor: C.blue, borderTopColor: C.blueHi, borderLeftColor: C.blueHi, borderBottomColor: C.blueLo, borderRightColor: C.blueLo },
  bevelPrimaryDown: { backgroundColor: '#4a4be0', borderTopColor: C.blueLo, borderLeftColor: C.blueLo, borderBottomColor: C.blueHi, borderRightColor: C.blueHi },

  paneOuter: { borderWidth: 2, borderColor: C.black, backgroundColor: C.pane, overflow: 'hidden' },
  paneInner: { flex: 1, backgroundColor: C.pane, borderWidth: 3,
    borderTopColor: C.paneEdge, borderLeftColor: C.paneEdge, borderBottomColor: '#fff', borderRightColor: '#fff' },
  paneHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: C.navy, paddingHorizontal: 10, height: 30 },
  caption: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 26, flexDirection: 'row', alignItems: 'center',
    gap: 6, paddingHorizontal: 8, backgroundColor: 'rgba(10,15,60,0.9)' },
  slotTag: { position: 'absolute', top: 5, left: 5, paddingHorizontal: 6, backgroundColor: C.navy },
  lockTag: { position: 'absolute', top: 5, right: 5, paddingHorizontal: 6, borderWidth: 2, borderColor: C.black, backgroundColor: 'rgba(10,15,60,0.75)' },
  lockTagOn: { backgroundColor: C.gold },

  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.navy, paddingHorizontal: 10, height: 38 },
  goldBtn: { backgroundColor: C.gold, borderWidth: 2, borderColor: C.black, paddingHorizontal: 8, paddingVertical: 1 },

  modalDim: { flex: 1, backgroundColor: 'rgba(5,8,30,0.6)', justifyContent: 'center', padding: 14 },
  window: { width: '100%', maxWidth: 440, alignSelf: 'center', borderWidth: 3, borderColor: C.black, backgroundColor: C.pane },
  winTitle: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, backgroundColor: C.navy },
  winFooter: { flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 2, borderTopColor: C.paneEdge },
  input: { fontFamily: F, fontSize: 24, color: C.ink, backgroundColor: '#fff', height: 46, paddingHorizontal: 10, borderWidth: 3,
    borderTopColor: C.paneEdge, borderLeftColor: C.paneEdge, borderBottomColor: '#dcdaf0', borderRightColor: '#dcdaf0' },

  toast: { position: 'absolute', alignSelf: 'center', top: '42%', backgroundColor: C.navy, borderWidth: 3, borderColor: C.gold,
    paddingHorizontal: 16, paddingVertical: 8 },
  bezelFoot: { height: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  led: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#3cff6a', borderWidth: 1, borderColor: '#1a7a30' },
});
