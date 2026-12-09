'use client';

import {
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
  FieldError,
  Input,
  Label,
  Text,
  TextArea,
} from 'react-aria-components';

export type TextFieldProps = Omit<AriaTextFieldProps, 'className' | 'children' | 'spellCheck'> & {
  label: string;
  description?: string;
  /** Message for an invalid field; defaults to the browser's validation message. */
  errorMessage?: string;
  placeholder?: string;
  /** Off for emails, codes and usernames: a red underline there only distracts. */
  spellCheck?: boolean;
  multiline?: boolean;
  rows?: number;
};

const fieldClassName =
  'rounded-ui border border-field bg-surface px-3.5 py-3 text-body text-ink placeholder:text-ink-muted data-invalid:border-danger';

/** Labelled input or textarea with its description and error, wired for screen readers. */
export function TextField({
  label,
  description,
  errorMessage,
  placeholder,
  spellCheck,
  multiline = false,
  rows,
  ...props
}: TextFieldProps) {
  return (
    <AriaTextField {...props} className="flex flex-col gap-1.5">
      <Label className="text-ui font-medium">{label}</Label>
      {multiline ? (
        <TextArea
          rows={rows}
          placeholder={placeholder}
          spellCheck={spellCheck}
          className={fieldClassName}
        />
      ) : (
        <Input placeholder={placeholder} spellCheck={spellCheck} className={fieldClassName} />
      )}
      {description && (
        <Text slot="description" className="text-caption text-ink-muted">
          {description}
        </Text>
      )}
      <FieldError className="text-caption font-medium text-danger">{errorMessage}</FieldError>
    </AriaTextField>
  );
}
