Feature: ROOT uses a chat

  "every time i open the chat i need to scroll down"
  "apparesatnyl this is going to become cult knowledge"
  "and on desktop i cant even resize it, why show rezise option, but i cant resize"
  "when i shake my phone, ts adds the screenshot, btu the ui is unusbalne"
  "How could I prove that it's taking x amount of time before I even get to see the chat transcript?"
  "App knows about battery usage and reports it. Live"

  Scenario: ROOT opens a long chat
    Given I am ROOT with a long chat with the Node Agent open
    Then it stands at its newest message, and stays there
    And I can press a harness from there

  Scenario: ROOT drags the corner of a chat's window
    Given I am ROOT with a long chat with the Node Agent open
    When I drag the corner of its window smaller
    Then what I say to it stays in the window, and the transcript scrolls inside

  Scenario: ROOT shakes the phone
    Given I am ROOT on a phone
    When I shake it
    Then the screenshot is in the chat, and what I say to it stays on the screen

  # "Hide if everything is lower than 1s, otherwise show but able to dismiss"
  Scenario: ROOT opens a chat, and it says how long that took
    Given I am ROOT
    When I open the chat with the Node Agent
    Then it says how long it took to open, and each thing it waited on
    And the chat shows nothing of it, as everything took under a second

  Scenario: ROOT opens a chat whose transcript is slow to come
    Given I am ROOT
    And the node takes 3 seconds to give the transcript
    When I open the chat with the Node Agent
    Then it says it took longer to open than it should, and that the transcript is what it waited on
    And the chat shows it as an error window inside it, which I can dismiss
    And once dismissed, nothing of it is left

  Scenario: ROOT opens a chat whose harness is still arriving
    Given I am ROOT
    And the node offers the Node Agent's harness only once it has arrived
    When I open the chat with the Node Agent
    Then it says it was open only once the chat was drawn, the harness's arrival among what it waited on

  Scenario: ROOT presses another harness before the first has answered
    Given I am ROOT
    And the node takes 4 seconds to give the transcript in claude
    When I open the chat with the Node Agent
    And I press codex before claude has answered
    Then it says it was open once codex had answered, and not what claude still waits on

  Scenario: ROOT opens the chat of an element whose sessions are slow and none
    Given I am ROOT
    And the node takes 3 seconds to say an element agent has no sessions
    When I open the chat with the agent of "1  ROOT invites a user"
    Then it says the sessions are among what it waited on, for as long as it waited

  Scenario: ROOT opens a link naming a token while the node is slow to give the canvas
    Given the node takes 2 seconds to give the canvas
    When I open, as ROOT, a link naming a token
    Then the token says how long it took to open

  Scenario: ROOT opens a chat whose agent the node already said
    "Already answered it?"
    Given I am ROOT
    And the node takes 3 seconds to say who answers in claude alone
    When I open the chat with the Node Agent
    Then it says it was open without asking again who answers, the transcript asked as soon as the tabs were known
