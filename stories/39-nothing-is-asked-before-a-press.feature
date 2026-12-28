Feature: Nothing is asked before a press

  "ON A FRESH LOAD THE PAGE ASKS FOR BIOMETRIC RIGHT AWAY"
  "i did not do anything yet, i never clicked anything, it is going straight to biometitrc"

  Scenario: The page is opened and nothing is pressed
    Given I am signed out, in a browser this node knows
    When I open the page
    Then no biometric is asked
    And every way in is there to press

  Scenario: The fingerprint is pressed
    Given I am signed out, in a browser this node knows
    When I open the page
    And I press the fingerprint
    Then the biometric is asked once
