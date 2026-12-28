/**
 * Edit Expense Screen (REFACTORED v0.3.2)
 * 
 * Orchestrates extracted hooks and components for editing expenses.
 */

import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert, Modal, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { EditExpenseScreenProps } from '../types/navigation';
import { logger } from '../utils/logger';
import { getErrorMessage } from '../utils/errorHandler';
import { useAuth } from '../context/AuthContext';
import { updateExpense, createExpense, deleteExpense, suggestExpenses, type SuggestedExpenseMatch } from '../services/expenseService';
import { createCategory, getCategories, type Category } from '../services/categoryService';
import { getCategoryLoadStrings } from '../i18n/categoryLoadStrings';
import { buildCategoryOptions, nameKey } from './EditExpenseScreen/utils/categoryOptions';
import { createLabel } from '../services/labelService';
import { createTheme } from '../services/themeService';
import { useExpenseData, useExpenseForm, useSplitCalculator, DatePickerModal, SplitMembersInput } from './EditExpenseScreen/index';
import { AccordionSection } from '../components/AccordionSection';
import { confirmThenProceed } from '../utils/crossPlatformAlert';
import TypeAheadDropdown, { TypeAheadItem } from '../components/TypeAheadDropdown';
import FieldHelp from '../components/FieldHelp';
import { useTitleCaretAndFocusGuard } from '../hooks/useTitleCaretAndFocusGuard';
import KeyboardAwareScroll from '../components/KeyboardAwareScroll';

import { withNoneOption, pickedIdOrNull, optionalIdPayload } from '../utils/optionalPickerField';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  scrollContent: { padding: 12, paddingBottom: 100 },
  stickyFooter: { backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 12, paddingBottom: 20, flexDirection: 'row', gap: 10, borderTopWidth: 1, borderTopColor: '#e0e0e0', marginTop: 8 },
  formSection: { backgroundColor: '#fff', borderRadius: 6, padding: 12, marginBottom: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 1 },
  label: { fontSize: 13, fontWeight: '600', color: '#333', marginBottom: 6 },
  // Static (never toggled with suggestion state): changing elevation/zIndex on the
  // parent of the focused Title when the dropdown mounted made Android relayout it,
  // dropping Title focus onto the next focusable (Amount).
  formSectionRaised: { zIndex: 10, elevation: 10 },
  suggestionDropdown: { position: 'absolute', left: 12, right: 12, top: 72, maxHeight: 180, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 6, elevation: 6, zIndex: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 4 },
  required: { color: '#cc0000' },
  input: { borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 4, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: '#333', marginBottom: 8 },
  notesInput: { height: 60, textAlignVertical: 'top' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginBottom: 8 },
  flex1: { flex: 1 },
  categoryContainer: { marginBottom: 0 },
  categoryScroll: { display: 'none' },
  categoryButton: { display: 'none' },
  categoryButtonActive: { borderColor: '#0066cc', backgroundColor: '#e6f0ff' },
  categoryText: { fontSize: 12, color: '#666', fontWeight: '500' },
  categoryTextActive: { color: '#0066cc', fontWeight: '600' },
  buttonContainer: { flexDirection: 'row', gap: 10 },
  button: { flex: 1, paddingVertical: 10, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  updateButton: { backgroundColor: '#0066cc' },
  cancelButton: { backgroundColor: '#f0f0f0' },
  deleteButton: { backgroundColor: '#cc0000' },
  buttonText: { fontSize: 15, fontWeight: '600', color: '#fff' },
  cancelButtonText: { color: '#666' },
  errorText: { color: '#cc0000', fontSize: 11, marginTop: -6, marginBottom: 8 },
  pickerModal: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'flex-end' },
  pickerContent: { backgroundColor: '#fff', borderTopLeftRadius: 12, borderTopRightRadius: 12, paddingTop: 12, paddingBottom: 20, maxHeight: '80%' },
  pickerHeader: { paddingHorizontal: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#e0e0e0', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pickerTitle: { fontSize: 16, fontWeight: '700', color: '#000' },
  pickerItem: { paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  pickerItemText: { fontSize: 15, color: '#333' },
  readonlyInput: { backgroundColor: '#f5f5f5' },
  interactiveInput: { backgroundColor: '#fff', borderColor: '#0066cc', borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 10 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
});

export default function EditExpenseScreen({ navigation, route }: EditExpenseScreenProps) {
  const { expenseId, groupId, groupName, groupCurrencyCode = 'GBP' } = route.params || {};
  const { user } = useAuth();
  
  // Determine if CREATE or EDIT mode
  const isCreateMode = !expenseId;
  const categoryLoadStrings = getCategoryLoadStrings();
  const screenTitle = isCreateMode ? 'Create Expense' : 'Edit Expense';

  const { expense, categories: fetchedCategories, labels: fetchedLabels, themes: fetchedThemes, groupMembers, loading: dataLoading, error: dataError, categoriesError, retryCategories } = useExpenseData(expenseId, groupId);
  const { formState, updateField, setError, clearErrors, prefillFromExpense } = useExpenseForm(expense);
  const { splitState, addMember, removeMember, updateAmount, updatePercentage, setSplitType, getValidationError, getSplitPayload } = useSplitCalculator(formState.amount, formState.paidById, groupMembers, expense);

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [showLabelPicker, setShowLabelPicker] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [showPayerModal, setShowPayerModal] = useState(false);
  const [showSplitTypeModal, setShowSplitTypeModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Newly created categories/labels (via TypeAheadDropdown's "Add new") so
  // the freshly created item's name is available for display immediately,
  // without needing to refetch the full list.
  const [extraCategories, setExtraCategories] = useState<typeof fetchedCategories>([]);
  const [extraLabels, setExtraLabels] = useState<typeof fetchedLabels>([]);
  const [extraThemes, setExtraThemes] = useState<typeof fetchedThemes>([]);
  // The picker re-reads the group's category set each time it opens, so a
  // category another member just started using appears without leaving the screen.
  const [refreshedCategories, setRefreshedCategories] = useState<Category[] | null>(null);
  // Categories the user picked or was suggested: kept so the field label can always
  // resolve the selected id, even after a refresh drops it or name de-dup hides it.
  const [pickedCategories, setPickedCategories] = useState<Category[]>([]);
  const retainCategory = useCallback((category: Category | undefined) => {
    if (category) setPickedCategories((prev) => (prev.some((c) => c.id === category.id) ? prev : [...prev, category]));
  }, []);
  const { displayCategories, pickerCategories } = buildCategoryOptions(
    refreshedCategories ?? fetchedCategories,
    extraCategories,
    expense?.category,
    [...pickedCategories, ...fetchedCategories],
    formState.category
  );
  // Used for the default-to-Other lookup
  const categories = pickerCategories;
  const labels = [...fetchedLabels, ...extraLabels];
  const themes = [...fetchedThemes, ...extraThemes];

  // Title autocomplete + category suggestion (U9, R5, R8) -- CREATE mode
  // only; re-triggering this on an EDIT-mode title edit would prefill
  // members/amount/category over an already-saved expense's real data.
  const [suggestedMatches, setSuggestedMatches] = useState<SuggestedExpenseMatch[]>([]);
  const [suggestedCategoryId, setSuggestedCategoryId] = useState<number | null>(null);
  const suggestDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Guards against an out-of-order response: clearTimeout only cancels a
  // still-pending timer, not an in-flight request. If a newer keystroke's
  // request resolves before an older one, the older response must not
  // clobber the newer state -- only the latest requestId's response applies.
  const suggestRequestIdRef = useRef(0);
  // Once the user picks a category themselves (picker or a past suggestion),
  // later auto-suggestions must never override it.
  const categoryTouchedRef = useRef(false);
  const { titleInputRef, titleSelection, onTitleSelectionChange, armFocusLock, pinCaretAtEnd, onAmountFocus } = useTitleCaretAndFocusGuard();

  // Invalidate any pending/in-flight suggestion so a late response cannot
  // reopen the matches list or overwrite a category the user just chose.
  const cancelPendingSuggestion = useCallback(() => {
    suggestRequestIdRef.current += 1;
    if (suggestDebounceRef.current) {
      clearTimeout(suggestDebounceRef.current);
    }
  }, []);

  useEffect(() => cancelPendingSuggestion, [cancelPendingSuggestion]);

  const handleTitleChange = useCallback((val: string) => {
    updateField('title', val);

    if (!isCreateMode) {
      return;
    }

    if (suggestDebounceRef.current) {
      clearTimeout(suggestDebounceRef.current);
    }

    const trimmed = val.trim();
    if (!trimmed) {
      suggestRequestIdRef.current += 1;
      setSuggestedMatches([]);
      setSuggestedCategoryId(null);
      return;
    }

    const requestId = ++suggestRequestIdRef.current;
    suggestDebounceRef.current = setTimeout(() => {
      suggestExpenses(trimmed)
        .then((result) => {
          if (requestId !== suggestRequestIdRef.current) {
            return; // a newer request has since superseded this one
          }
          if (result.matches.length > 0) {
            armFocusLock();
          }
          setSuggestedMatches(result.matches);
          if (result.categorySuggestion && !categoryTouchedRef.current) {
            retainCategory(result.categorySuggestion.category);
            updateField('category', result.categorySuggestion.categoryId);
            setSuggestedCategoryId(result.categorySuggestion.categoryId);
          } else {
            setSuggestedCategoryId(null);
          }
        })
        .catch((error) => {
          // Non-critical enhancement -- fail silently, never block manual
          // form entry with an error banner.
          logger.error('Failed to fetch expense suggestions', error);
        });
    }, 300);
  }, [isCreateMode, updateField, retainCategory]);

  // Dismiss the dropdown once the title field loses focus. Taps on a suggestion
  // row still register because the form ScrollView and the dropdown use
  // keyboardShouldPersistTaps="handled" (the row's onPress fires without the
  // title input blurring first).
  const handleTitleBlur = useCallback(() => {
    cancelPendingSuggestion();
    setSuggestedMatches([]);
  }, [cancelPendingSuggestion]);

  const selectSuggestedMatch = useCallback((match: SuggestedExpenseMatch) => {
    cancelPendingSuggestion();
    // Picking a suggestion is an explicit choice: it replaces the partially
    // typed title with the full past title and fills every field the past
    // expense carried. Label/theme are only applied when the past expense had
    // one that is still selectable, so an existing choice is never cleared.
    updateField('title', match.title);
    pinCaretAtEnd(match.title.length);
    if (match.labelId != null && labels.some((l) => l.id === match.labelId)) {
      updateField('labelId', match.labelId);
    }
    if (match.themeId != null && themes.some((t) => t.id === match.themeId)) {
      updateField('themeId', match.themeId);
    }
    updateField('amount', match.amount.toString());
    // Without a category (disabled since), the current one is not the user's
    // pick: it stays, and can still be replaced by a later suggestion.
    if (match.categoryId !== undefined) {
      categoryTouchedRef.current = true;
      retainCategory(match.category);
      updateField('category', match.categoryId);
      setSuggestedCategoryId(null);
    }
    // Belt-and-suspenders per AE2: always default to today client-side even
    // though the backend already omits expenseDate from the payload.
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    updateField('date', todayStr);
    // findSimilarExpenses is deliberately global across all of the user's
    // groups (AE2), so a match's splitWithIds can include members of a
    // *different* group than the one currently being edited -- filter to
    // this group's actual members before prefilling (the backend also
    // rejects a non-member split on save, but silently dropping it here is
    // better UX than letting the user hit that error after picking a
    // suggestion that looked fine).
    const groupMemberIds = new Set(groupMembers.map((member) => member.id));
    match.splitWithIds.filter((memberId) => groupMemberIds.has(memberId)).forEach((memberId) => addMember(memberId));
    setSuggestedMatches([]);
  }, [updateField, addMember, groupMembers, labels, themes, cancelPendingSuggestion, pinCaretAtEnd, retainCategory]);

  // Set header with group name on the right and title
  useEffect(() => {
    navigation.setOptions({
      headerTitle: screenTitle,
      headerRight: () => (
        <Text style={{ fontSize: 14, fontWeight: '700', color: '#0066cc', marginRight: 16 }}>
          {groupName}
        </Text>
      ),
    });
  }, [navigation, groupName, screenTitle]);

  useEffect(() => {
    if (expense) {
      prefillFromExpense(expense);
      if (expense.splitWith?.length > 0) {
        // setSplitType FIRST - it recomputes default AMOUNT/PERCENTAGE
        // values for whatever members exist at the time it's called. Calling
        // it after addMember/updateAmount (as before) clobbered the just-
        // hydrated saved values with a freshly (and, at this point in the
        // render cycle, zero-based) computed equal split, since formState.amount
        // hasn't been prefilled yet on this render.
        setSplitType(expense.splitType as any);

        // Deduplicate members before adding
        const uniqueMemberIds = [...new Set(expense.splitWith.map(u => u.id))];
        uniqueMemberIds.forEach(userId => addMember(userId));

        if (expense.splitType === 'PERCENTAGE' && expense.splitPercentage?.length > 0) {
          // Load percentages directly from array (index 0+ = member 0+)
          expense.splitWith.forEach((user, idx) => {
            if (expense.splitPercentage?.[idx]) {
              updatePercentage(user.id, expense.splitPercentage[idx].toString());
            }
          });
        } else if (expense.splitType === 'AMOUNT' && expense.splitAmount?.length > 0) {
          // Load amounts directly from array (index 0+ = member 0+)
          expense.splitWith.forEach((user, idx) => {
            if (expense.splitAmount?.[idx]) {
              updateAmount(user.id, expense.splitAmount[idx].toString());
            }
          });
        }
      }
    }
  }, [expense]);

  // In CREATE mode, default category to "Other" once categories load so the
  // field is never blank/blocking; users can still change it via the picker.
  useEffect(() => {
    if (isCreateMode && !formState.category && categories.length > 0) {
      // Name de-dup can hide the built-in behind the user's own "Other".
      const otherCategory =
        categories.find(c => c.code === 'OTHER') ?? categories.find(c => nameKey(c.label) === 'other');
      if (otherCategory) {
        updateField('category', otherCategory.id);
      }
    }
  }, [isCreateMode, categories, formState.category, updateField]);

  // Refresh the group's category set whenever the picker opens (best effort:
  // on failure the list loaded with the screen stays).
  useEffect(() => {
    if (!showCategoryPicker) return;
    let cancelled = false;
    (async () => {
      try {
        const latest = await getCategories(groupId);
        if (!cancelled && Array.isArray(latest)) setRefreshedCategories(latest);
      } catch (refreshError) {
        logger.warn('Failed to refresh categories', { error: getErrorMessage(refreshError) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showCategoryPicker, groupId]);

  // In CREATE mode, default "Paid By" to the logged-in user, since they're
  // usually the one paying when they're the one adding the expense. Users
  // can still change it via the payer picker.
  useEffect(() => {
    if (isCreateMode && !formState.paidById && user) {
      updateField('paidById', user.id);
    }
  }, [isCreateMode, user, formState.paidById, updateField]);

  const validateForm = useCallback((): boolean => {
    clearErrors();
    const newErrors: Record<string, string> = {};
    if (!formState.title.trim()) newErrors.title = 'Title is required';
    if (!formState.amount || parseFloat(formState.amount) <= 0) newErrors.amount = 'Amount must be > 0';
    if (!formState.category) newErrors.category = 'Select a category';
    if (!formState.paidById) newErrors.paidById = 'Select who paid';
    const splitError = getValidationError();
    if (splitError) newErrors.split = splitError;
    Object.entries(newErrors).forEach(([field, msg]) => setError(field, msg));
    return Object.keys(newErrors).length === 0;
  }, [formState, getValidationError, clearErrors, setError]);

  const handleUpdate = useCallback(async () => {
    // A late suggestion response must not mutate the form once submit begins.
    cancelPendingSuggestion();

    // Validate form FIRST, show errors if any
    if (!validateForm()) {
      logger.warn('Form validation failed', { errors: formState.errors });
      
      // Check which field failed
      const firstError = Object.values(formState.errors).find(e => e);
      if (firstError) {
        Alert.alert('Validation Error', firstError);
      }
      return;
    }

    // For EDIT mode, expense must be loaded
    if (!isCreateMode && !expense) {
      logger.warn('Expense not loaded yet');
      return;
    }

    setSubmitting(true);
    try {
      const splitPayload = getSplitPayload();
      
      
      const payload: any = {
        title: formState.title.trim(),
        amount: parseFloat(formState.amount),
        categoryId: formState.category,
        labelId: optionalIdPayload(formState.labelId, expense?.labelId, isCreateMode),
        themeId: optionalIdPayload(formState.themeId, expense?.themeId, isCreateMode),
        paidById: formState.paidById,
        expenseDate: formState.date,
        currency: currency,  // ← ADD CURRENCY!
        notes: formState.notes.trim() || undefined,
        ...(isCreateMode && suggestedCategoryId !== null ? { suggestedCategoryId } : {}),
        ...splitPayload
      };
      
      
      if (isCreateMode) {
        // CREATE mode
        logger.info('Creating expense', { groupId, paidById: formState.paidById, splitType: splitState.splitType });
        payload.groupId = groupId;
        await createExpense(payload);
        logger.info('Expense created successfully', { groupId, title: formState.title });
        Alert.alert('Success', 'Expense created');
      } else {
        // EDIT mode
        logger.info('Attempting update', { expenseId, paidById: formState.paidById, splitType: splitState.splitType });
        await updateExpense(expenseId, payload);
        logger.info('Expense updated successfully', { expenseId, title: formState.title });
        Alert.alert('Success', 'Expense updated');
      }
      
      navigation.goBack();
    } catch (err: any) {
      const msg = getErrorMessage(err);
      logger.error(isCreateMode ? 'Create failed' : 'Update failed', err, { 
        [isCreateMode ? 'groupId' : 'expenseId']: isCreateMode ? groupId : expenseId, 
        errorMsg: msg 
      });
      Alert.alert('Error', msg || `Failed to ${isCreateMode ? 'create' : 'update'} expense`);
    } finally {
      setSubmitting(false);
    }
  }, [formState, expense, validateForm, getSplitPayload, expenseId, groupId, isCreateMode, navigation, splitState.splitType, cancelPendingSuggestion]);

  const handleDelete = useCallback(() => {
    if (!expenseId) return;
    confirmThenProceed(
      'Delete Expense',
      `Are you sure you want to delete "${expense?.title ?? 'this expense'}"? This cannot be undone.`,
      'Delete',
      async () => {
        setDeleting(true);
        try {
          await deleteExpense(expenseId);
          logger.info('Expense deleted successfully', { expenseId });
          navigation.goBack();
        } catch (err: any) {
          const msg = getErrorMessage(err);
          logger.error('Delete failed', err, { expenseId, errorMsg: msg });
          Alert.alert('Error', msg || 'Failed to delete expense');
        } finally {
          setDeleting(false);
        }
      }
    );
  }, [expenseId, expense, navigation]);

  if (dataLoading) return (<View style={styles.loadingContainer}><ActivityIndicator size="large" color="#0066cc" /><Text style={{ marginTop: 12, color: '#666' }}>Loading...</Text></View>);
  if (dataError) return (<View style={styles.loadingContainer}><Text style={{ color: '#cc0000', fontSize: 16, marginBottom: 16 }}>{dataError}</Text><TouchableOpacity style={[styles.button, styles.updateButton]} onPress={() => navigation.goBack()}><Text style={styles.buttonText}>Go Back</Text></TouchableOpacity></View>);

  const currency = expense?.currency.code || groupCurrencyCode;

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAwareScroll contentContainerStyle={styles.scrollContent}>
        <Modal visible={showPayerModal} transparent animationType="slide" onRequestClose={() => setShowPayerModal(false)}><SafeAreaView style={styles.pickerModal}><View style={styles.pickerContent}><View style={styles.pickerHeader}><Text style={styles.pickerTitle}>Who Paid?</Text><TouchableOpacity onPress={() => setShowPayerModal(false)} testID="edit-expense-paid-by-modal-close-button"><Text style={{ fontSize: 14, color: '#0066cc', fontWeight: '600' }}>Done</Text></TouchableOpacity></View><ScrollView>{groupMembers.map(member => (<TouchableOpacity key={member.id} style={[styles.pickerItem, formState.paidById === member.id && { backgroundColor: '#e6f0ff' }]} onPress={() => { updateField('paidById', member.id); setShowPayerModal(false); }} testID={`edit-expense-paid-by-option-${member.id}`}><Text style={[styles.pickerItemText, formState.paidById === member.id && { color: '#0066cc', fontWeight: '600' }]}>{member.name}</Text></TouchableOpacity>))}</ScrollView></View></SafeAreaView></Modal>
        <View style={styles.formSection}><Text style={styles.label}>Paid By <Text style={styles.required}>*</Text></Text><TouchableOpacity style={[styles.input, { justifyContent: 'center' }]} onPress={() => setShowPayerModal(true)} testID="edit-expense-paid-by-picker-button"><Text style={{ color: formState.paidById ? '#333' : '#999' }}>{groupMembers.find(m => m.id === formState.paidById)?.name || 'Select payer...'}</Text></TouchableOpacity>{formState.errors.paidById && <Text style={styles.errorText}>{formState.errors.paidById}</Text>}</View>
        <View style={[styles.formSection, styles.formSectionRaised]}>
          <Text style={styles.label}>Title <Text style={styles.required}>*</Text></Text>
          <TextInput ref={titleInputRef} selection={titleSelection} onSelectionChange={(e) => onTitleSelectionChange(e.nativeEvent.selection)} style={styles.input} placeholder="e.g., Dinner" value={formState.title} onChangeText={handleTitleChange} onBlur={handleTitleBlur} editable={!submitting} testID="edit-expense-title-input" />
          {formState.errors.title && <Text style={styles.errorText}>{formState.errors.title}</Text>}
          {suggestedMatches.length > 0 && (
            // Bounded, scrollable overlay under the Title field: never grows the form.
            <View style={styles.suggestionDropdown} testID="edit-expense-title-suggestions">
              <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {suggestedMatches.map((match) => (
                  <TouchableOpacity
                    key={match.expenseId}
                    style={styles.pickerItem}
                    onPress={() => selectSuggestedMatch(match)}
                    testID={`edit-expense-title-suggestion-${match.expenseId}`}
                  >
                    <Text style={styles.pickerItemText}>{match.title} — {currency} {match.amount}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}
        </View>
        <View style={styles.formSection}><View style={styles.row}><View style={{width: 70}}><Text style={styles.label}>Currency</Text><TextInput style={[styles.input, styles.readonlyInput]} value={currency} editable={false} testID="edit-expense-currency-input" /></View><View style={styles.flex1}><Text style={styles.label}>Amount <Text style={styles.required}>*</Text></Text><TextInput style={styles.input} placeholder="0.00" value={formState.amount} onFocus={onAmountFocus} onChangeText={val => {
              // Reject negative amounts
              if (val.startsWith('-')) {
                return;
              }
              updateField('amount', val);
            }} keyboardType="decimal-pad" editable={!submitting} testID="edit-expense-amount-input" />{formState.errors.amount && <Text style={styles.errorText}>{formState.errors.amount}</Text>}</View><View style={styles.flex1}><Text style={styles.label}>Split Type</Text><TouchableOpacity style={[styles.input, { justifyContent: 'center' }]} onPress={() => setShowSplitTypeModal(true)} disabled={submitting} testID="edit-expense-split-type-picker-button"><Text style={{ color: '#333' }}>{splitState.splitType === 'EQUAL' ? 'Equal' : splitState.splitType === 'AMOUNT' ? 'AMOUNT' : 'Percentage'}</Text></TouchableOpacity></View></View></View>
        <View style={styles.row}>
          <View style={styles.flex1}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={styles.label}>Category <Text style={styles.required}>*</Text></Text>
              <FieldHelp topic="Category" testIDPrefix="edit-expense-category" />
            </View>
            <TouchableOpacity style={[styles.interactiveInput, { justifyContent: 'center', paddingVertical: 12 }]} onPress={() => setShowCategoryPicker(true)} disabled={submitting} testID="edit-expense-category-picker-button">
              <Text style={{ color: formState.category ? '#333' : '#666', fontSize: 14, fontWeight: '500' }}>{displayCategories.find(c => c.id === formState.category)?.label || 'Select category...'}</Text>
            </TouchableOpacity>
            {categoriesError && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }} testID="edit-expense-category-error">
                <Text style={[styles.errorText, { marginTop: 0, marginBottom: 0 }]}>{categoryLoadStrings.loadFailed}</Text>
                <TouchableOpacity onPress={retryCategories} disabled={submitting} testID="edit-expense-category-retry-button">
                  <Text style={[styles.errorText, { marginTop: 0, marginBottom: 0, marginLeft: 8, fontWeight: '600', textDecorationLine: 'underline' }]}>{categoryLoadStrings.retry}</Text>
                </TouchableOpacity>
              </View>
            )}
            {formState.errors.category && <Text style={styles.errorText}>{formState.errors.category}</Text>}
          </View>
          <View style={styles.flex1}>
            <Text style={styles.label}>When</Text>
            <TouchableOpacity style={[styles.interactiveInput, { justifyContent: 'center', paddingVertical: 12 }]} onPress={() => setShowDatePicker(true)} disabled={submitting} testID="edit-expense-date-picker-button">
              <Text style={{ color: '#333', fontSize: 14, fontWeight: '500' }}>{formState.date}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.formSection}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.label}>Label (optional)</Text>
            <FieldHelp topic="Label" testIDPrefix="edit-expense-label" />
          </View>
          <TouchableOpacity style={[styles.interactiveInput, { justifyContent: 'center', paddingVertical: 12 }]} onPress={() => setShowLabelPicker(true)} disabled={submitting} testID="edit-expense-label-picker-button">
            <Text style={{ color: formState.labelId ? '#333' : '#666', fontSize: 14, fontWeight: '500' }}>{labels.find(l => l.id === formState.labelId)?.name || 'Select label...'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.formSection}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.label}>Theme (optional)</Text>
            <FieldHelp topic="Theme" testIDPrefix="edit-expense-theme" />
          </View>
          <TouchableOpacity style={[styles.interactiveInput, { justifyContent: 'center', paddingVertical: 12 }]} onPress={() => setShowThemePicker(true)} disabled={submitting} testID="edit-expense-theme-picker-button">
            <Text style={{ color: formState.themeId ? '#333' : '#666', fontSize: 14, fontWeight: '500' }}>{themes.find(t => t.id === formState.themeId)?.name || 'Select theme...'}</Text>
          </TouchableOpacity>
        </View>

        <TypeAheadDropdown
          visible={showThemePicker}
          title="Select Theme"
          items={withNoneOption('No theme', themes.map((theme): TypeAheadItem => ({ id: theme.id, name: theme.name })))}
          onSelect={(item) => updateField('themeId', pickedIdOrNull(item))}
          onCreateNew={async (name) => {
            const created = await createTheme(name);
            setExtraThemes(prev => [...prev, created]);
            return { id: created.id, name: created.name };
          }}
          onClose={() => setShowThemePicker(false)}
          placeholder="Search themes..."
          testIDPrefix="edit-expense-theme"
          selectedId={formState.themeId}
        />

        <TypeAheadDropdown
          visible={showCategoryPicker}
          title="Select Category"
          items={pickerCategories.map((cat): TypeAheadItem => ({ id: cat.id, name: cat.label }))}
          onSelect={(item) => {
            cancelPendingSuggestion();
            categoryTouchedRef.current = true;
            retainCategory(pickerCategories.find((c) => c.id === item.id));
            updateField('category', item.id);
          }}
          onCreateNew={async (name) => {
            cancelPendingSuggestion();
            categoryTouchedRef.current = true;
            // Retyping the selected or current category's name must not move the
            // expense to a twin row.
            const listed = pickerCategories.find((c) => nameKey(c.label) === nameKey(name));
            if (listed && (listed.id === formState.category || listed.id === expense?.category?.id)) {
              return { id: listed.id, name: listed.label };
            }
            const created = await createCategory(name, groupId);
            setExtraCategories(prev => [...prev, created]);
            retainCategory(created);
            return { id: created.id, name: created.label };
          }}
          onClose={() => setShowCategoryPicker(false)}
          placeholder="Search categories..."
          testIDPrefix="edit-expense-category"
          selectedId={formState.category}
        />

        <TypeAheadDropdown
          visible={showLabelPicker}
          title="Select Label"
          items={withNoneOption('No label', labels.map((label): TypeAheadItem => ({ id: label.id, name: label.name })))}
          onSelect={(item) => updateField('labelId', pickedIdOrNull(item))}
          onCreateNew={async (name) => {
            const created = await createLabel(name);
            setExtraLabels(prev => [...prev, created]);
            return { id: created.id, name: created.name };
          }}
          onClose={() => setShowLabelPicker(false)}
          placeholder="Search labels..."
          testIDPrefix="edit-expense-label"
          selectedId={formState.labelId}
        />

        <DatePickerModal visible={showDatePicker} selectedDate={formState.date} onSelectDate={date => updateField('date', date)} onClose={() => setShowDatePicker(false)} />

        {/* Split Type Modal */}
        <Modal visible={showSplitTypeModal} transparent animationType="slide" onRequestClose={() => setShowSplitTypeModal(false)}>
          <SafeAreaView style={styles.pickerModal}>
            <View style={styles.pickerContent}>
              <View style={styles.pickerHeader}>
                <Text style={styles.pickerTitle}>Split Type</Text>
                <TouchableOpacity onPress={() => setShowSplitTypeModal(false)} testID="edit-expense-split-type-modal-close-button">
                  <Text style={{ fontSize: 14, color: '#0066cc', fontWeight: '600' }}>Done</Text>
                </TouchableOpacity>
              </View>
              <ScrollView>
                {[
                  { value: 'EQUAL', label: 'Equal - Divide equally' },
                  { value: 'AMOUNT', label: 'AMOUNT - Each person\'s share' },
                  { value: 'PERCENTAGE', label: 'Percentage - By percentage' },
                ].map(option => (
                  <TouchableOpacity
                    key={option.value}
                    style={[styles.pickerItem, splitState.splitType === option.value && { backgroundColor: '#e6f0ff' }]}
                    onPress={() => {
                      setSplitType(option.value as any);
                      setShowSplitTypeModal(false);
                    }}
                    testID={`edit-expense-split-type-option-${option.value}`}
                  >
                    <Text style={[styles.pickerItemText, splitState.splitType === option.value && { color: '#0066cc', fontWeight: '600' }]}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </SafeAreaView>
        </Modal>

        <View style={styles.formSection}><Text style={styles.label}>Split (Optional)</Text><SplitMembersInput members={groupMembers} paidById={formState.paidById} splitWithIds={splitState.splitWithIds} splitAmount={splitState.splitAmount} splitPercentage={splitState.splitPercentage} splitType={splitState.splitType} totalAmount={formState.amount} currency={currency} onAddMember={addMember} onRemoveMember={removeMember} onUpdateAmount={updateAmount} onUpdatePercentage={updatePercentage} errors={formState.errors} /></View>

        <AccordionSection title="Additional Notes" isOptional={true} defaultExpanded={formState.notes.length > 0}><TextInput style={[styles.input, styles.notesInput]} testID="edit-expense-notes-input" placeholder="Add details..." value={formState.notes} onChangeText={val => updateField('notes', val)} multiline editable={!submitting} /></AccordionSection>

        <View style={styles.stickyFooter}>
          {!isCreateMode && (
            <TouchableOpacity
              style={[styles.button, styles.deleteButton]}
              onPress={handleDelete}
              disabled={submitting || deleting}
              testID="delete-expense-button"
              accessible={true}
              accessibilityLabel="Delete expense"
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>{deleting ? 'Deleting...' : 'Delete'}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[styles.button, styles.updateButton]} onPress={handleUpdate} disabled={submitting || deleting} testID="edit-expense-save-button">
            <Text style={styles.buttonText}>{submitting ? 'Saving...' : 'Save'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.button, styles.cancelButton]} onPress={() => navigation.goBack()} disabled={submitting || deleting} testID="edit-expense-cancel-button">
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
        </KeyboardAwareScroll>
    </SafeAreaView>
  );
}
