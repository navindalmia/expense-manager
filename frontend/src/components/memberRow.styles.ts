/** Member row styles shared by the Edit Group and Add Member modals. */
import type { TextStyle, ViewStyle } from 'react-native';

export const memberRowStyles: {
  memberItem: ViewStyle;
  memberInfo: ViewStyle;
  memberName: TextStyle;
  memberEmail: TextStyle;
} = {
  memberItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  memberInfo: { flex: 1 },
  memberName: { fontSize: 13, fontWeight: '600', color: '#333' },
  memberEmail: { fontSize: 12, color: '#999', marginTop: 2 },
};
