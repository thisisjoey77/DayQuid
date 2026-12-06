type Release = {
  version: string;
  title: string;
  highlights: { title: string; description: string }[];
};

// Add a new entry at the top when a release warrants an announcement.
export const releases: [Release, ...Release[]] = [
  {
    version: "0.2.0",
    title: "Payment Inbox",
    highlights: [
      {
        title: "Import Chase payments",
        description: "Choose Import CSV on the calendar to review purchases from a Chase credit card or checking export. DayQuid suggests recognizable payee names before you import.",
      },
      {
        title: "Organize payees in bulk",
        description: "Assign multiple payees to a category or use Review cleanup under Payees to merge old statement labels into familiar names.",
      },
      {
        title: "Delete payments by date range",
        description: "In Settings → Payment data, review payments by payment date or date added before deleting them.",
      },
    ],
  },
];
