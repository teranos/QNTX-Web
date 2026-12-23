Feature: Usage is the approved screen

  "the ceiling hit item is clear because only it will have visual language that indicates its hit, so its redder. when you open it it comes a more orangeish red with diagonal lines, and when you press pause, it stays yellow until its limit reset."
  "and when i press +0.50, that project limit for that week becomes 3.50, and it becomes the normal operational color"
  "The $20.00 is shown, but you can't change it there. lame"
  "use the darker red as the main red."
  "never draw diagonal stripes over or under text"
  "in rest state the sparkline graph should look diffrent, so they all cohere regardless of being in a stopped or paused state."
  "i want the pause to be there as well, and just like the sentry one, i want to be able to edit the 3.00"
  "what we want to see, is not a simple per day, but compared to previous weeks"
  "so no more /d but simply + or - N%"
  "seeing you will have left before reset, that is the noteworthy event, but it matters most in 3, 2 and 1 day before"
  "at current rate / 3% left after reset"
  "having 70% left after reset is quite bad."
  "i think we need to just replace the sparkline itself with usage as its own."
  "running out of minutes is BAD"
  "it's more like you cashed in green, it's not like there is red, but there is blue which is the prediction. and Purple being cashed in."
  "so i have good control over where i allocate spend to, given a week."
  "why cant we make the DX radically simpler"
  "just make teranos/elements claude artifacts as valid ui"
  "it's also something you would want to see in Usage in claude section, so you can see how your 1y logins are on different namespaces and if action is needed."
  "Claude Code is one thing. to login to Claude belongs to it."
  "the namespace logins can be its own bar that only get's revealed after you have expanded the Claude Code section"
  "that bar can be pressed and then you see all your namespace logins using your login."
  "garden would need to be tapped itself and expand and show the login option there, and who's login it is."

  @slow
  Scenario Outline: every box stands where it was approved, on a <screen>
    Given I am ROOT on the mock, on a <screen>
    When I open Usage, and the approved screen beside it
    Then every box is as approved
    When I open the repository at its ceiling
    Then every box is as approved
    When I press Pause on it
    Then every box is as approved
    When I press +$0.50 on it
    Then every box is as approved
    When I press Pause on it
    Then every box is as approved
    When I press Resume on it
    Then every box is as approved
    When I say it may have $4.00 a week
    Then every box is as approved
    When I open abcd-nl
    Then its month's max says 20.00, as approved
    When I say abcd-nl may have $25 a month
    Then its month's max says 25.00, as approved
    When I open abcd-nl
    When I open what is billed nothing
    Then every box is as approved
    When I open the Sentry project that errors
    Then every box is as approved
    When I press Pause on the Sentry project
    Then every box is as approved
    When I expand Claude Code
    Then every box is as approved
    When I press Namespace logins
    Then every box is as approved
    When I tap garden
    Then every box is as approved
    When I press Log in on garden
    Then every box is as approved

    Examples:
      | screen  |
      | phone   |
      | desktop |
