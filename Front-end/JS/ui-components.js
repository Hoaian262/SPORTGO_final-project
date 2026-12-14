export function confirmAction(question) {
    const dialog = document.createElement('dialog');
    if (typeof dialog.showModal !== 'function') return Promise.resolve(window.confirm(question));
    dialog.className = 'sg-card sg-dialog';
    dialog.setAttribute('aria-label', question);
    const text = document.createElement('p');
    text.textContent = question;
    const form = document.createElement('form');
    form.method = 'dialog';
    form.className = 'sg-live-actions';
    for (const [value, label] of [['cancel', 'Quay lại'], ['confirm', 'Xác nhận']]) {
        const button = document.createElement('button');
        button.value = value;
        button.textContent = label;
        button.className = 'court-card-button';
        if (value === 'cancel') button.autofocus = true;
        form.append(button);
    }
    dialog.append(text, form);
    document.body.append(dialog);
    return new Promise(resolve => {
        dialog.addEventListener('close', () => {
            const accepted = dialog.returnValue === 'confirm';
            dialog.remove();
            resolve(accepted);
        }, { once: true });
        dialog.showModal();
    });
}
