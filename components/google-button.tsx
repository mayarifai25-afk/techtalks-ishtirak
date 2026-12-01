"use client";

type GoogleButtonProps = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
};

export default function GoogleButton({
  label,
  onClick,
  disabled = false,
}: GoogleButtonProps) {
  return (
    <button
      className="ishtirak-google"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <svg aria-hidden="true" height="18" viewBox="0 0 48 48" width="18">
        <path
          d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"
          fill="#FFC107"
        />
        <path
          d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
          fill="#FF3D00"
        />
        <path
          d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
          fill="#4CAF50"
        />
        <path
          d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"
          fill="#1976D2"
        />
      </svg>
      {label}
    </button>
  );
}