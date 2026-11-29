import { type FormEvent, startTransition } from 'react';

/**
 * React 19 empties a `<form action={…}>` after its action runs, even when the save failed and
 * the action returned errors, so the admin would lose what they typed. Submitting through this
 * handler runs the same action without the reset (a successful save redirects anyway).
 *
 *   <form action={formAction} onSubmit={submitKeepingValues(formAction)}>
 *
 * `action` stays on the form for submits before the page has hydrated.
 */
export function submitKeepingValues(formAction: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // the clicked button's name/value (e.g. "Save and add another") goes along, as in a normal submit
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(event.currentTarget, submitter);
    startTransition(() => formAction(data));
  };
}
