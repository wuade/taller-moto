import { useKeepAwake } from 'expo-keep-awake';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { TASKS, type LogEntry } from '../../data/eliminator500';
import { type DoneWhen, parseDoneWhen } from '../../logic/doneWhen';
import { costOfEntry } from '../../logic/expenses';
import { formatDate, formatKm, todayIso } from '../../logic/format';
import { formatEuros, parseEuros, sumEuros } from '../../logic/money';
import { unmountedPurchases } from '../../logic/parts';
import { NOTE_MAX } from '../../logic/state';
import { describeInterval, isPendingMount, lastEntry, taskStatus } from '../../logic/status';
import { useStore } from '../../store/StoreProvider';
import {
  Body,
  Button,
  Card,
  Checkbox,
  Eyebrow,
  Pill,
  Screen,
  Title,
  TorqueCard,
  makeInputStyle,
} from '../../ui/components';
import { levelColors, useColors } from '../../ui/theme';

export default function TaskScreen() {
  // La pantalla no se apaga mientras sigues los pasos con las manos sucias.
  useKeepAwake();
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, markDone, deleteEntry, setNote } = useStore();
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [confirming, setConfirming] = useState<string | null>(null);
  const [cost, setCost] = useState('');
  const [place, setPlace] = useState('');
  const [costError, setCostError] = useState<string | null>(null);
  // Hecho otro día: se apunta con la fecha y los km de ese día.
  const [otherDay, setOtherDay] = useState(false);
  const [dayText, setDayText] = useState(() => formatDate(todayIso()));
  const [dayKmText, setDayKmText] = useState(() => String(state.km));
  const [whenError, setWhenError] = useState<string | null>(null);
  const [note, setNoteText] = useState('');
  // Nota de un trabajo ya apuntado que se está escribiendo o cambiando.
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const task = TASKS.find((t) => t.id === id);
  if (!task) {
    return (
      <Screen>
        <Title>No encuentro esta tarea</Title>
        <Button label="Volver a Qué toca" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  const entries = state.log[task.id] ?? [];
  const status = taskStatus(task, entries, state.km, new Date());
  const pending = isPendingMount(task, entries);
  const lc = levelColors(c, status.level);
  const last = lastEntry(entries);
  const history = [...entries].reverse();
  const doneToday = last?.km === state.km;
  // Lo comprado para este trabajo ya está en Gastos: al marcarlo hecho solo falta lo que cueste hacerlo.
  const bought = sumEuros(unmountedPurchases(state, task.id).map((e) => e.amount));

  return (
    <Screen>
      <Stack.Screen options={{ title: task.name }} />

      <View style={{ gap: 6 }}>
        <View style={styles.statusRow}>
          {pending ? (
            <Pill label="Sin montar" fg={c.warn} bg={c.warnBg} />
          ) : (
            <Pill label={status.label} fg={lc.fg} bg={lc.bg} />
          )}
          <Text style={{ color: c.muted, flexShrink: 1 }}>{pending ? task.pending : status.detail}</Text>
        </View>
        <Title>{task.name}</Title>
        <Body muted>
          {describeInterval(task)}. Fuente: {task.intervalSource}.
        </Body>
        {task.note ? <Body>{task.note}</Body> : null}
      </View>

      <Card>
        <Eyebrow>Necesitas</Eyebrow>
        <Body>{task.tools}</Body>
      </Card>

      <View style={{ gap: 10 }}>
        {task.steps.map((step, i) => (
          <View
            key={i}
            style={[
              styles.step,
              { backgroundColor: c.surface, borderColor: c.line, opacity: checked[i] ? 0.6 : 1 },
            ]}
          >
            <Checkbox
              checked={Boolean(checked[i])}
              label={`Paso ${i + 1} hecho`}
              onToggle={() => setChecked((s) => ({ ...s, [i]: !s[i] }))}
            />
            <View style={styles.stepBody}>
              <Body>
                <Text style={{ fontWeight: '800' }}>{i + 1}. </Text>
                {step.text}
              </Body>
              {step.torque ? <TorqueCard tkey={step.torque} override={state.overrides[step.torque]} /> : null}
            </View>
          </View>
        ))}
      </View>

      {doneToday ? null : (
        <View style={{ gap: 8 }}>
          <Text style={{ color: c.muted, fontSize: 13 }}>
            {bought > 0
              ? `Lo que compraste para esto ya está en Gastos (${formatEuros(bought)}). Apunta aquí solo la mano de obra y dónde se hizo (opcional).`
              : 'Lo que costó y dónde se hizo (opcional)'}
          </Text>
          <View style={styles.costRow}>
            <TextInput
              accessibilityLabel={bought > 0 ? 'Mano de obra, en euros' : 'Lo que costó, en euros'}
              placeholder={bought > 0 ? 'Mano de obra €' : 'Coste €'}
              placeholderTextColor={c.muted}
              keyboardType="decimal-pad"
              value={cost}
              onChangeText={(text) => {
                setCost(text);
                setCostError(null);
              }}
              style={[makeInputStyle(c), styles.costInput]}
            />
            <TextInput
              accessibilityLabel="Dónde se hizo"
              placeholder="Dónde"
              placeholderTextColor={c.muted}
              value={place}
              onChangeText={(text) => {
                setPlace(text);
                setCostError(null);
              }}
              style={[makeInputStyle(c), styles.placeInput]}
            />
          </View>
          {costError ? <Text style={{ color: c.danger }}>{costError}</Text> : null}
          <TextInput
            accessibilityLabel="Nota del trabajo"
            placeholder="Nota (opcional): aceite usado, quién lo hizo, par aplicado…"
            placeholderTextColor={c.muted}
            multiline
            maxLength={NOTE_MAX}
            value={note}
            onChangeText={setNoteText}
            style={[makeInputStyle(c), styles.noteInput]}
          />
          {otherDay ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.muted, fontSize: 13 }}>Cuándo lo hiciste y los km que tenía la moto ese día</Text>
              <View style={styles.costRow}>
                <TextInput
                  accessibilityLabel="Fecha en que lo hiciste"
                  placeholder="dd/mm/aaaa"
                  placeholderTextColor={c.muted}
                  keyboardType="numbers-and-punctuation"
                  value={dayText}
                  onChangeText={(text) => {
                    setDayText(text);
                    setWhenError(null);
                  }}
                  style={[makeInputStyle(c), styles.costInput]}
                />
                <TextInput
                  accessibilityLabel="Km de ese día"
                  placeholder="Km"
                  placeholderTextColor={c.muted}
                  keyboardType="number-pad"
                  value={dayKmText}
                  onChangeText={(text) => {
                    setDayKmText(text);
                    setWhenError(null);
                  }}
                  style={[makeInputStyle(c), styles.costInput]}
                />
              </View>
              {whenError ? <Text style={{ color: c.danger }}>{whenError}</Text> : null}
              <View style={{ alignSelf: 'flex-start' }}>
                <Button
                  small
                  kind="ghost"
                  label="Es de hoy"
                  onPress={() => {
                    setOtherDay(false);
                    setWhenError(null);
                  }}
                />
              </View>
            </View>
          ) : (
            <View style={{ alignSelf: 'flex-start' }}>
              <Button small kind="ghost" label="Lo hice otro día" onPress={() => setOtherDay(true)} />
            </View>
          )}
        </View>
      )}
      <Button
        label={
          doneToday
            ? `Ya registrado a ${formatKm(state.km)}`
            : otherDay
              ? 'Apuntar como hecho ese día'
              : `Marcar hecho a ${formatKm(state.km)}`
        }
        disabled={doneToday}
        onPress={() => {
          const amount = cost.trim() ? parseEuros(cost) : null;
          if (cost.trim() && amount === null) {
            return setCostError('Escribe el coste en euros, por ejemplo 85 o 120,50. Si no lo sabes, déjalo vacío.');
          }
          if (amount === null && place.trim()) {
            return setCostError('Para apuntar dónde se hizo, escribe también lo que costó (puede ser 0).');
          }
          let when: DoneWhen | undefined;
          if (otherDay) {
            const parsed = parseDoneWhen(dayText, dayKmText, {
              taskId: task.id,
              km: state.km,
              log: state.log,
              now: new Date(),
            });
            if ('error' in parsed) return setWhenError(parsed.error);
            when = parsed;
          }
          markDone(task.id, amount !== null ? { amount, concept: task.name, place } : undefined, when, note);
          router.back();
        }}
      />
      {otherDay ? null : (
        <Body muted>
          Antes de marcarlo, comprueba que los km de la pantalla principal son los del cuentakilómetros. Si lo hiciste
          otro día, pulsa «Lo hice otro día».
        </Body>
      )}

      <View style={{ gap: 8 }}>
        <Eyebrow>Historial</Eyebrow>
        {history.length === 0 ? <Body muted>Aún sin registros.</Body> : null}
        {history.map((entry: LogEntry) => {
          const key = `${entry.km}|${entry.date}`;
          const paid = costOfEntry(state.expenses, task.id, entry.date);
          const editing = editingNote === key;
          return (
            <View key={key} style={[styles.historyItem, { borderColor: c.line }]}>
              <View style={styles.historyRow}>
                <Text style={{ color: c.ink, flex: 1, fontVariant: ['tabular-nums'] }}>
                  {formatDate(entry.date)} · {formatKm(entry.km)}
                  {entry.km === 0 ? ' (de fábrica)' : ''}
                  {paid !== null ? ` · ${formatEuros(paid)}` : ''}
                </Text>
                {confirming === key ? (
                  <View style={styles.confirmRow}>
                    <Button
                      small
                      kind="danger"
                      label={paid !== null ? 'Borrar con su gasto' : 'Borrar'}
                      onPress={() => {
                        deleteEntry(task.id, entry);
                        setConfirming(null);
                      }}
                    />
                    <Button small kind="ghost" label="No" onPress={() => setConfirming(null)} />
                  </View>
                ) : (
                  <View style={styles.confirmRow}>
                    {editing || entry.km === 0 ? null : (
                      <Button
                        small
                        kind="ghost"
                        label={entry.note ? 'Editar nota' : 'Nota'}
                        onPress={() => {
                          setEditingNote(key);
                          setNoteDraft(entry.note ?? '');
                        }}
                      />
                    )}
                    <Button small kind="ghost" label="Quitar" onPress={() => setConfirming(key)} />
                  </View>
                )}
              </View>
              {editing ? (
                <View style={{ gap: 6 }}>
                  <TextInput
                    accessibilityLabel={`Nota del trabajo del ${formatDate(entry.date)}`}
                    placeholder="Aceite usado, quién lo hizo, par aplicado…"
                    placeholderTextColor={c.muted}
                    multiline
                    autoFocus
                    maxLength={NOTE_MAX}
                    value={noteDraft}
                    onChangeText={setNoteDraft}
                    style={[makeInputStyle(c), styles.noteInput]}
                  />
                  <View style={styles.confirmRow}>
                    <Button
                      small
                      label="Guardar nota"
                      onPress={() => {
                        setNote(task.id, entry, noteDraft);
                        setEditingNote(null);
                      }}
                    />
                    <Button small kind="ghost" label="Cancelar" onPress={() => setEditingNote(null)} />
                  </View>
                </View>
              ) : entry.note ? (
                <Text style={{ color: c.muted }}>{entry.note}</Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  step: { flexDirection: 'row', gap: 12, borderWidth: 1, borderRadius: 10, padding: 12 },
  stepBody: { flex: 1, minWidth: 0 },
  historyItem: { gap: 6, borderBottomWidth: 1, paddingVertical: 6 },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  noteInput: { minHeight: 64, textAlignVertical: 'top' },
  confirmRow: { flexDirection: 'row', gap: 6 },
  costRow: { flexDirection: 'row', gap: 8 },
  costInput: { flex: 1, minWidth: 0 },
  placeInput: { flex: 1.4, minWidth: 0 },
});
