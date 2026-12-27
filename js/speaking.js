
/* ================= EDUNEST IELTS · Speaking AI (session 8) =================
 * The examiner's voice reads each question; the student answers aloud; the answers of one part go to api-ielts in one request
 * ("iais"), which sends them to Google Gemini with the IELTS examiner instructions and returns the band and the feedback.
 * The audio is not stored anywhere.
 * Full mock = Part 1, then Part 2, then Part 3 on the topic of the Part 2 card; each part is checked as soon as it is recorded
 * (smaller uploads), and the overall band is the IELTS average of the three parts' criteria.
 * Sound: the examiner voice reads the questions by default (his rule 06.12.2026: "I DON'T SAY NO SOUND, STUDENTS NEED TO ANSWER
 * THE QUESTIONS"); the student can turn it off. No beeps and no vibration. */
const CLOUD_URL="https://tuffyskazbkbezsghgtk.supabase.co/functions/v1/api-ielts";
const ST='edunest_ielts:';
const BANK={"p1":[{"id":"p1-01","t":"Work and studies","s":"a","q":["Do you work or are you a student?","What do you like most about your studies or your job?","Is there anything you would like to change about your studies or work?","What do you plan to do after you finish your studies?"],"v":1},{"id":"p1-02","t":"Hometown","s":"a","q":["Where is your hometown?","What do you like most about your hometown?","Has your hometown changed much since you were a child?","Would you like to live in your hometown in the future? Why or why not?"],"v":1},{"id":"p1-03","t":"Home","s":"a","q":["Do you live in a house or an apartment?","Which room in your home do you like the most?","What would you like to change about your home?","Do you plan to live there for a long time?","Who do you live with?"],"v":1},{"id":"p1-04","t":"Your neighbourhood","s":"a","q":["Can you describe the area where you live?","What do you like about your neighbourhood?","Is it a good place for young people? Why?","How could your area be improved?","Do you know many of your neighbours?"],"v":1},{"id":"p1-05","t":"Rubbish","s":"27","q":["Do you recycle at home?","Is rubbish a big problem in your city?","What do people in your country usually throw away?","Did you learn about recycling at school?","How can we produce less rubbish?"],"v":1},{"id":"p1-06","t":"Collecting things","s":"27","q":["Do you collect anything?","Did you collect anything when you were a child?","Why do you think people like collecting things?","Is there anything you would like to collect in the future?"],"v":1},{"id":"p1-07","t":"Street markets","s":"27","q":["Are there any street markets near your home?","What can people buy at street markets in your country?","Do you prefer street markets or supermarkets? Why?","When did you last go to a market?"],"v":1},{"id":"p1-08","t":"Names","s":"27","q":["Does your name have a special meaning?","Who chose your name?","Would you like to change your name? Why or why not?","Are there any popular names in your country right now?"],"v":1},{"id":"p1-09","t":"Politeness","s":"27","q":["Are people in your country generally polite?","Who taught you to be polite when you were a child?","Is it important for children to learn good manners? Why?","Have you ever met someone who was very rude?"],"v":1},{"id":"p1-10","t":"Travelling","s":"27","q":["Do you like travelling?","Where did you go on your last trip?","Do you prefer to travel alone or with other people?","Which place would you like to visit in the future?"],"v":1},{"id":"p1-11","t":"Computers","s":"27","q":["How often do you use a computer?","What do you usually use a computer for?","When did you first learn to use a computer?","Do you think computers will become more important in the future?"],"v":1},{"id":"p1-12","t":"Saying thank you","s":"27","q":["Do you often say thank you?","In what situations do people in your country say thank you?","Is it important to thank people? Why?","Have you ever forgotten to thank someone?"],"v":1},{"id":"p1-13","t":"Clothes","s":"27","q":["What kind of clothes do you usually wear?","Do you wear different clothes on weekdays and at weekends?","Do you like shopping for clothes?","Did you wear a uniform at school?"],"v":1},{"id":"p1-14","t":"Boredom","s":"27","q":["Do you often feel bored?","What do you do when you feel bored?","What kind of things make you bored?","Did you get bored more often as a child?"],"v":1},{"id":"p1-15","t":"Reading","s":"27","q":["Do you like reading?","What kind of books do you usually read?","Do you prefer paper books or e-books? Why?","Did you read a lot when you were a child?"],"v":1},{"id":"p1-16","t":"Paper","s":"27","q":["How often do you use paper in your daily life?","Do you prefer writing on paper or typing?","Do you think people use less paper than before?","Should we try to save paper? Why?"],"v":1},{"id":"p1-17","t":"Tiredness","s":"27","q":["When do you usually feel tired?","What do you do when you feel tired?","Do you think young people get tired more easily today?"],"v":1},{"id":"p1-18","t":"Headphones","s":"26","q":["Do you often use headphones?","What do you usually listen to with your headphones?","Do you think using headphones a lot is bad for people?","Have you ever bought expensive headphones?"]},{"id":"p1-19","t":"Singing","s":"26","q":["Do you like singing?","Did you sing at school when you were a child?","Do people in your country sing at special events?","Would you like to take singing lessons?"]},{"id":"p1-20","t":"Zoos","s":"26","q":["Have you been to a zoo recently?","Did you go to zoos as a child?","Do you think zoos are good for animals?","What is your favourite zoo animal?"]},{"id":"p1-21","t":"Wild animals","s":"26","q":["Have you ever seen a wild animal?","Which wild animals live in your country?","Do you like watching programmes about wild animals?","Should we protect wild animals? Why?"]},{"id":"p1-22","t":"Flowers","s":"26","q":["Do you like flowers?","Do people in your country give flowers as gifts?","Have you ever grown flowers?","What is your favourite flower?"]},{"id":"p1-23","t":"Countryside","s":"26","q":["Have you ever lived in the countryside?","What do people do for fun in the countryside?","Would you like to live in the countryside in the future?","How is the countryside different from the city?"]},{"id":"p1-24","t":"Memory","s":"26","q":["Do you have a good memory?","What kind of things do you find easy to remember?","How do you remember important things?","Do you think your memory is better now than when you were younger?"]},{"id":"p1-25","t":"Landscapes","s":"26","q":["What kind of landscapes do you like?","Are there beautiful landscapes in your country?","Do you like taking photos of landscapes?","Would you prefer to live near the mountains or near the sea?"]},{"id":"p1-26","t":"Jokes","s":"26","q":["Do you like telling jokes?","Do you have a friend who is very funny?","What kind of things make you laugh?","Do people in your country often joke at work or at school?"]},{"id":"p1-27","t":"Social media","s":"26","q":["Which social media apps do you use?","How much time do you spend on social media every day?","Do you think social media is good for young people?"]},{"id":"p1-28","t":"Sitting","s":"26","q":["Do you sit for long periods every day?","Where do you usually sit when you study or work?","Do you think sitting too much is unhealthy?","What do you do to avoid sitting for too long?"]},{"id":"p1-29","t":"Advertisements","s":"26","q":["Do you pay attention to advertisements?","Where do you usually see advertisements?","Have you ever bought something because of an advertisement?"]},{"id":"p1-30","t":"Ambitions","s":"26","q":["Did you have any ambitions when you were a child?","What is your biggest ambition now?","Do you think it is important to have ambitions?","Have your ambitions changed as you got older?"]},{"id":"p1-31","t":"Mirrors","s":"26","q":["How often do you look in the mirror?","Do you have many mirrors in your home?","Do you think people look in the mirror too much?","Have you ever bought a mirror?"]},{"id":"p1-32","t":"Music","s":"26","q":["What kind of music do you like?","When do you usually listen to music?","Can you play a musical instrument?","Has your taste in music changed since you were a child?"]},{"id":"p1-33","t":"Tidiness","s":"26","q":["Are you a tidy person?","Is your room usually tidy?","Were you tidy when you were a child?","Do you think it is important to keep your workplace tidy?"]},{"id":"p1-34","t":"Websites","s":"26","q":["Which websites do you visit most often?","What makes a website good?","Do you use websites for studying?","Have you ever bought anything from a website?"]},{"id":"p1-35","t":"Watches","s":"26","q":["Do you wear a watch?","Have you ever received a watch as a gift?","Why do some people wear expensive watches?","Do you think people still need watches now that they have phones?"]},{"id":"p1-36","t":"Shopping","s":"26","q":["Do you like shopping?","Do you prefer shopping online or in shops?","How often do you go shopping?","What was the last thing you bought?"]},{"id":"p1-37","t":"Cars","s":"26","q":["Do you have a car?","Do you like travelling by car?","Are cars popular in your country?","Would you like to buy a car in the future?"]},{"id":"p1-38","t":"Parks","s":"26","q":["Do you often go to parks?","What do you usually do in a park?","Are there enough parks in your city?","Did you go to parks when you were a child?"]},{"id":"p1-39","t":"Science","s":"26","q":["Did you like science at school?","Which science subject do you find most interesting?","Do you watch science programmes on TV or online?"]},{"id":"p1-40","t":"Outer space","s":"26","q":["Are you interested in outer space?","Would you like to travel into space one day?","Do you like looking at the stars at night?"]}],"p2":[{"id":"p2-01","t":"Describe an ancient city in your country that you would like to visit.","s":"27","pts":["where it is","what you know about it","why you would like to go there"],"ex":"and explain what you would like to do there.","p3":"Ancient cities"},{"id":"p2-02","t":"Describe a time when you answered a phone call from a stranger in a public place.","s":"27","pts":["where you were","why you answered the phone","what the call was about"],"ex":"and explain how you felt about the situation.","p3":"Talking to strangers"},{"id":"p2-03","t":"Describe a time when you had to listen to someone talk about something that did not interest you.","s":"27","pts":["who the person was","what they talked about","why you were not interested"],"ex":"and explain how you felt while you were listening.","p3":"Listening"},{"id":"p2-04","t":"Describe a person you have never lived with but would like to live with.","s":"27","pts":["who the person is","how you know them","whether it would be possible to live together"],"ex":"and explain why you would like to live with this person.","p3":"Living together"},{"id":"p2-05","t":"Describe a risk you took that you thought would go badly but ended well.","s":"27","pts":["what the risk was","why you thought it might go wrong","what actually happened"],"ex":"and explain why you think it was a good risk to take.","p3":"Risk-taking"},{"id":"p2-06","t":"Describe a time when you were extremely busy.","s":"27","pts":["when it was","what you had to do","why you had so much to do"],"ex":"and explain how you felt at that time.","p3":"Being busy"},{"id":"p2-07","t":"Describe a person you know who enjoys taking photos.","s":"27","pts":["who the person is","what they like to photograph","when and where they usually take photos"],"ex":"and explain why you think they enjoy it.","p3":"Photography"},{"id":"p2-08","t":"Describe something you do that wastes your time.","s":"27","pts":["what it is","how often you do it","why you do it"],"ex":"and explain why you think it is a waste of time.","p3":"Time-wasting activities"},{"id":"p2-09","t":"Describe something you saved money to buy.","s":"27","pts":["what it was","why you wanted it","how long it took you to save the money"],"ex":"and explain how you felt when you finally bought it.","p3":"Money management"},{"id":"p2-10","t":"Describe a time when you received good service.","s":"27","pts":["what the service was","where you received it","who gave you the service"],"ex":"and explain why you think it was good.","p3":"Services"},{"id":"p2-11","t":"Describe a course that impressed you.","s":"27","pts":["what the course was about","where you took it","what you learned from it"],"ex":"and explain why it impressed you.","p3":"Courses"},{"id":"p2-12","t":"Describe a skill you learned when you were a child.","s":"27","pts":["what the skill is","when and how you learned it","who taught it to you"],"ex":"and explain how useful it has been for you.","p3":"Skills"},{"id":"p2-13","t":"Describe a gift you would like to buy for a friend.","s":"27","pts":["who the friend is","what you would like to buy","why you chose this gift"],"ex":"and explain why you think your friend would like it.","p3":"Gift-giving"},{"id":"p2-14","t":"Describe a time when you lost something important.","s":"27","pts":["what you lost","when and where you lost it","what you did when you noticed it was missing"],"ex":"and explain how you felt about it.","p3":"Losing and finding things"},{"id":"p2-15","t":"Describe a person you met recently and would like to know better.","s":"27","pts":["who the person is","where and when you met them","what you already know about them"],"ex":"and explain why you would like to know more about them."},{"id":"p2-16","t":"Describe a city you have visited and would like to visit again.","s":"27","pts":["which city it is","when you went there","what you did there"],"ex":"and explain why you would like to go back.","p3":"Cities"},{"id":"p2-17","t":"Describe a noisy place you have been to.","s":"27","pts":["where it was","when you went there","what made it so noisy"],"ex":"and explain how you felt about being there."},{"id":"p2-18","t":"Describe a crowded place you have been to.","s":"27","pts":["where it was","when you went there","why it was so crowded"],"ex":"and explain how you felt about being in such a crowded place."},{"id":"p2-19","t":"Describe a craftsperson you know, for example someone who makes things by hand.","s":"27","pts":["who the person is","what they make","how you know them"],"ex":"and explain why you find their work interesting."},{"id":"p2-20","t":"Describe a time when you saw a child behave badly.","s":"27","pts":["when and where it happened","who the child was","what the child did"],"ex":"and explain how you felt about the situation.","p3":"Raising kids"},{"id":"p2-21","t":"Describe a public building where you enjoy spending time, such as a library or a sports centre.","s":"27","pts":["what the building is","where it is","what you usually do there"],"ex":"and explain why you enjoy spending time there."},{"id":"p2-22","t":"Describe an interesting conversation you remember well.","s":"27","pts":["who you talked to","when and where it happened","what you talked about"],"ex":"and explain why you still remember it."},{"id":"p2-23","t":"Describe a goal you set and achieved.","s":"27","pts":["what the goal was","when you set it","what you did to achieve it"],"ex":"and explain how you felt when you achieved it.","p3":"Goals"},{"id":"p2-24","t":"Describe a food you do not like at all.","s":"27","pts":["what the food is","when you first tried it","what you dislike about it"],"ex":"and explain why it is your least favourite food."},{"id":"p2-25","t":"Describe a journey you did not enjoy.","s":"27","pts":["where you were going","when you made the journey","who you travelled with"],"ex":"and explain why you did not enjoy it."},{"id":"p2-26","t":"Describe an interesting older person you know.","s":"27","pts":["who the person is","how you know them","what makes them interesting"],"ex":"and explain why you enjoy talking to them."},{"id":"p2-27","t":"Describe an enjoyable evening you spent with your friends.","s":"27","pts":["when it was","who you were with","what you did together"],"ex":"and explain why you enjoyed the evening.","p3":"Spending time"},{"id":"p2-28","t":"Describe a time when you helped a child.","s":"27","pts":["when it was","how you helped the child","how easy or difficult it was"],"ex":"and explain how you felt about helping.","p3":"Raising kids"},{"id":"p2-29","t":"Describe a person you know who wears unusual clothes.","s":"27","pts":["who the person is","what kind of clothes they wear","when you usually see them in these clothes"],"ex":"and explain what you think about their style."},{"id":"p2-30","t":"Describe an object you think is beautiful, for example a piece of jewellery or a car.","s":"27","pts":["what the object is","where you saw it","what it looks like"],"ex":"and explain why you think it is beautiful."},{"id":"p2-31","t":"Describe a film that made you laugh.","s":"27","pts":["what the film was","when you watched it","what it was about"],"ex":"and explain why it made you laugh.","p3":"Movies"},{"id":"p2-32","t":"Describe a successful sportsperson from your area.","s":"27","pts":["who the person is","which sport they play","what they have achieved"],"ex":"and explain why you think they are successful.","p3":"Famous people"},{"id":"p2-33","t":"Describe a uniform you wear now or wore in the past.","s":"27","pts":["what the uniform looks like","where you wore it","how long you wore it"],"ex":"and explain how you felt about wearing it."},{"id":"p2-34","t":"Describe a time when someone asked for your opinion.","s":"27","pts":["who asked you","what they asked about","what you told them"],"ex":"and explain why they wanted your opinion.","p3":"Changing your opinion"},{"id":"p2-35","t":"Describe a friend you remember well.","s":"27","pts":["who the friend is","how you met","what you did together"],"ex":"and explain why you remember this friend so well."},{"id":"p2-36","t":"Describe a place in nature where you enjoy spending time.","s":"27","pts":["where the place is","what it looks like","what you usually do there"],"ex":"and explain why you enjoy being there.","p3":"Outdoor place"},{"id":"p2-37","t":"Describe a sportsperson who did very well in a sports event.","s":"27","pts":["who the sportsperson is","what sport they do","which event they did well in"],"ex":"and explain why you were impressed by their performance.","p3":"Famous people"},{"id":"p2-38","t":"Describe an exciting book you have read.","s":"27","pts":["what the book was","when you read it","what it was about"],"ex":"and explain why you found it exciting."},{"id":"p2-39","t":"Describe a person you know who sings well.","s":"27","pts":["who the person is","what kind of songs they sing","when you first heard them sing"],"ex":"and explain why you think they are a good singer."},{"id":"p2-40","t":"Describe a place where you saw a lot of animals.","s":"27","pts":["where the place was","when you went there","what animals you saw"],"ex":"and explain how you felt about seeing so many animals."},{"id":"p2-41","t":"Describe an interview with a famous person that you watched or read.","s":"27","pts":["who the famous person was","where or when you saw the interview","what the person talked about"],"ex":"and explain why you found the interview interesting.","p3":"Famous people"},{"id":"p2-42","t":"Describe a person you know who likes planting trees or flowers.","s":"27","pts":["who the person is","what they like to plant","where they usually plant things"],"ex":"and explain why you think they enjoy it."},{"id":"p2-43","t":"Describe a party you went to and enjoyed.","s":"27","pts":["when and where the party was","who you went with","what happened at the party"],"ex":"and explain why you enjoyed it.","p3":"Organization"},{"id":"p2-44","t":"Describe a very organised person you know.","s":"27","pts":["who the person is","how you know them","how they stay organised"],"ex":"and explain why you think they are so well organised.","p3":"Organization"},{"id":"p2-45","t":"Describe a person you know who loves history.","s":"27","pts":["who the person is","how you know them","what kind of history interests them"],"ex":"and explain why you think they love history."},{"id":"p2-46","t":"Describe a happy person you know.","s":"27","pts":["who the person is","how you know them","what makes them happy"],"ex":"and explain why you think they are usually happy."},{"id":"p2-47","t":"Describe a person you know who has healthy habits.","s":"27","pts":["who the person is","what healthy habits they have","how you know about these habits"],"ex":"and explain why you think these habits are good for them."},{"id":"p2-48","t":"Describe a place you went to for the first time recently.","s":"26","pts":["where it was","what was special about it","who you went with"],"ex":"and explain how you felt about the visit."},{"id":"p2-49","t":"Describe a special cake you were given.","s":"26","pts":["what kind of cake it was","who gave it to you","why you were given it"],"ex":"and explain why you liked it.","p3":"Gift-giving"},{"id":"p2-50","t":"Describe a tall building in your country that you like or dislike.","s":"26","pts":["what the building is","where it is","what it looks like"],"ex":"and explain why you like or dislike it.","p3":"Skyscrapers"},{"id":"p2-51","t":"Describe a time when you had to get up very early.","s":"26","pts":["when it was","why you had to get up early","what you did that day"],"ex":"and explain how you felt about getting up so early.","p3":"Waking early"},{"id":"p2-52","t":"Describe a person you know who loves growing plants.","s":"26","pts":["who the person is","what plants they grow","where they grow them"],"ex":"and explain why you think they love doing it."},{"id":"p2-53","t":"Describe a traditional product from your country.","s":"26","pts":["what the product is","how it is made","who usually buys or uses it"],"ex":"and explain why you would like to make it yourself.","p3":"Traditional product"},{"id":"p2-54","t":"Describe a rule at school, at work or at home that you do not like.","s":"26","pts":["what the rule is","where the rule exists","who made the rule"],"ex":"and explain why you do not like it."},{"id":"p2-55","t":"Describe a long walk you went on.","s":"26","pts":["where you walked","who you were with","how long the walk took"],"ex":"and explain how you felt during and after the walk."},{"id":"p2-56","t":"Describe a new invention that you find useful.","s":"26","pts":["what the invention is","when you first heard about it","how people use it"],"ex":"and explain why you think it is useful.","p3":"Technology"},{"id":"p2-57","t":"Describe an interesting story about an animal that you heard or read.","s":"26","pts":["what the animal was","where you heard or read the story","what happened in the story"],"ex":"and explain why you found it interesting."},{"id":"p2-58","t":"Describe an interesting neighbour you have.","s":"26","pts":["who the neighbour is","how long you have known them","what you do when you meet"],"ex":"and explain why you think this neighbour is interesting."},{"id":"p2-59","t":"Describe an important event in your life.","s":"26","pts":["what the event was","when it happened","who was there with you"],"ex":"and explain why it was important to you."},{"id":"p2-60","t":"Describe something you lost and then found again.","s":"26","pts":["what you lost","where you lost it","how you found it"],"ex":"and explain how you felt when you found it.","p3":"Losing and finding things"},{"id":"p2-61","t":"Describe an interesting video you watched online.","s":"26","pts":["what the video was about","where and when you watched it","what you found interesting about it"],"ex":"and explain how you felt after watching it."},{"id":"p2-62","t":"Describe a food people in your country eat on special occasions.","s":"26","pts":["what the food is","when people eat it","how it is made"],"ex":"and explain why people like it.","p3":"Traditional product"},{"id":"p2-63","t":"Describe a live sports event you watched.","s":"26","pts":["what the event was","where and when it took place","who you watched it with"],"ex":"and explain how you felt while watching it.","p3":"Famous people"},{"id":"p2-64","t":"Describe a place you visited that you would recommend to other people.","s":"26","pts":["where it is","what you did there","who you went with"],"ex":"and explain why you would recommend it.","p3":"Outdoor place"},{"id":"p2-65","t":"Describe an important decision you made.","s":"26","pts":["what the decision was","when you made it","what the result was"],"ex":"and explain why it was important.","p3":"Changing your opinion"},{"id":"p2-66","t":"Describe a time when you worked in a team.","s":"26","pts":["what the team was like","why you joined it","what you did together"],"ex":"and explain how you felt about working in this team.","p3":"Challenges"},{"id":"p2-67","t":"Describe a home you like but would not want to live in.","s":"26","pts":["where it is","what it looks like","whose home it is"],"ex":"and explain why you would not want to live there.","p3":"Housing"},{"id":"p2-68","t":"Describe an important river or lake in your country.","s":"26","pts":["what it is called","where it is","what you know about it"],"ex":"and explain why it is important.","p3":"Water sports and transport"},{"id":"p2-69","t":"Describe something you did to learn a language.","s":"26","pts":["which language it was","what you did","how it helped you"],"ex":"and explain why you were learning this language.","p3":"Language"},{"id":"p2-70","t":"Describe a law that protects the environment.","s":"26","pts":["what the law is","how you first learned about it","who benefits from it"],"ex":"and explain how you feel about this law."},{"id":"p2-71","t":"Describe a special day out that did not cost much money.","s":"26","pts":["where you went","what you did","who you were with"],"ex":"and explain why the day was special.","p3":"Relaxation"},{"id":"p2-72","t":"Describe a happy event that you organised successfully.","s":"26","pts":["what the event was","where it took place","how you organised it"],"ex":"and explain how the event went.","p3":"Organization"},{"id":"p2-73","t":"Describe a time when you were stuck in a traffic jam.","s":"26","pts":["where it was","where you were going","what you did while you were waiting"],"ex":"and explain how you felt about it.","p3":"Traffic jams"},{"id":"p2-74","t":"Describe a long-term goal you would like to achieve.","s":"26","pts":["what the goal is","why you chose it","how you plan to achieve it"],"ex":"and explain why this goal is important to you.","p3":"Goals"},{"id":"p2-75","t":"Describe a problem you had with a piece of technology.","s":"26","pts":["what the problem was","when it happened","how you solved it"],"ex":"and explain how you felt about the problem.","p3":"Technology"},{"id":"p2-76","t":"Describe a person who helped you solve a problem.","s":"26","pts":["who the person is","what the problem was","how they helped you"],"ex":"and explain what the result was.","p3":"Problem-solving"},{"id":"p2-77","t":"Describe a person you know who moved to a new home.","s":"26","pts":["who the person is","where they moved to","why they moved"],"ex":"and explain how they feel about their new home.","p3":"Relocation"},{"id":"p2-78","t":"Describe the person you spend the most time with.","s":"26","pts":["who the person is","how you know them","what you usually do together"],"ex":"and explain why you spend so much time with them.","p3":"Spending time"},{"id":"p2-79","t":"Describe a time when you got something for free.","s":"26","pts":["what it was","who gave it to you","why you got it for free"],"ex":"and explain how you felt about it.","p3":"Free things"},{"id":"p2-80","t":"Describe a film you enjoyed watching.","s":"26","pts":["what the film was","when and where you watched it","what it was about"],"ex":"and explain why you enjoyed it.","p3":"Movies"},{"id":"p2-81","t":"Describe something you do to help you concentrate.","s":"26","pts":["what it is","how often you do it","when you started doing it"],"ex":"and explain how it helps you.","p3":"Concentration"},{"id":"p2-82","t":"Describe a time when you felt bored.","s":"26","pts":["when it happened","where you were","what you were doing"],"ex":"and explain why you felt bored.","p3":"Boredom"},{"id":"p2-83","t":"Describe a successful businessperson you know or know about.","s":"26","pts":["who the person is","what business they do","how you know about them"],"ex":"and explain why you think they are successful.","p3":"Famous people"},{"id":"p2-84","t":"Describe a time when you worked or would like to work abroad for a short time.","s":"26","pts":["where it was or would be","what job you did or would do","how long you stayed or would stay"],"ex":"and explain how you felt or would feel about it.","p3":"Working abroad"},{"id":"p2-85","t":"Describe a family member you would like to work with.","s":"26","pts":["who the person is","what they do","what kind of work you could do together"],"ex":"and explain why you would like to work with them.","p3":"Family"},{"id":"p2-86","t":"Describe a well-known person in your country.","s":"26","pts":["who the person is","what they are known for","how you first heard about them"],"ex":"and explain how you feel about them.","p3":"Famous people"},{"id":"p2-87","t":"Describe a person who learned something new without a teacher.","s":"26","pts":["who the person is","what they learned","how they learned it"],"ex":"and explain what you think about learning this way.","p3":"Learning new things"},{"id":"p2-88","t":"Describe a place in the countryside that you visited.","s":"26","pts":["where the place is","what it looks like","what you did there"],"ex":"and explain how you felt about the visit.","p3":"Countryside"},{"id":"p2-89","t":"Describe a person working in medicine that you would like to work with.","s":"26","pts":["who the person is","how you know about them","what work they do"],"ex":"and explain why you would like to work with them.","p3":"Medicine"},{"id":"p2-90","t":"Describe a time when you broke something and then repaired it.","s":"26","pts":["what you broke","how it got broken","how you repaired it"],"ex":"and explain how you felt after repairing it.","p3":"Repairing things"},{"id":"p2-91","t":"Describe an outdoor place you often go to.","s":"26","pts":["what the place is","where it is","what you usually do there"],"ex":"and explain why you like going there.","p3":"Outdoor place"},{"id":"p2-92","t":"Describe a person who inspires you.","s":"26","pts":["who the person is","how you know them","what qualities they have"],"ex":"and explain why they inspire you.","p3":"Inspiration"},{"id":"p2-93","t":"Describe a time when you sent a message or an email and waited a long time for a reply.","s":"26","pts":["who you sent it to","what it was about","how long you waited"],"ex":"and explain how you felt while you were waiting.","p3":"Communication"},{"id":"p2-94","t":"Describe an advertisement with a famous person in it.","s":"26","pts":["what the advertisement was for","which famous person was in it","where you saw it"],"ex":"and explain how you felt about the advertisement.","p3":"Celebrity endorsement"},{"id":"p2-95","t":"Describe a TV series you enjoy watching.","s":"26","pts":["what the series is","what it is about","who the main characters are"],"ex":"and explain why you enjoy watching it."}],"p3":[{"id":"p3-01","t":"Ancient cities","s":"27","q":["Why do people like visiting ancient cities?","Should governments spend money on protecting old cities? Why?","What can young people learn from visiting historical places?","How does tourism affect ancient cities, both positively and negatively?","Do you think modern cities will be interesting to people in a thousand years?"],"v":1},{"id":"p3-02","t":"Talking to strangers","s":"27","q":["Is it safe to talk to strangers? Why or why not?","Why are some people more comfortable talking to strangers than others?","How do people in your country usually behave when they use their phones in public?","Should there be rules about using phones in public places?","Do you think people talk to strangers less than they did in the past?"],"v":1},{"id":"p3-03","t":"Listening","s":"27","q":["Why is listening an important skill?","Do you think people are better at talking or at listening? Why?","In which jobs is it most important to be a good listener?","How can parents teach children to listen to others?","Has technology made people worse listeners?"],"v":1},{"id":"p3-04","t":"Living together","s":"27","q":["What are the advantages of living with other people?","What problems can happen when people share a home?","Is it common for young people in your country to live with their parents? Why?","Do you think more people will live alone in the future?"],"v":1},{"id":"p3-05","t":"Risk-taking","s":"27","q":["Why do some people enjoy taking risks?","Are young people more willing to take risks than older people? Why?","What kinds of risks should people avoid?","Is it important to take risks in business?","Can taking risks help people grow? How?"],"v":1},{"id":"p3-06","t":"Being busy","s":"27","q":["Why are people so busy nowadays?","Is it good to be busy all the time?","How can people manage their time better?","Are students today busier than students in the past?","What do busy people do to relax?"],"v":1},{"id":"p3-07","t":"Photography","s":"27","q":["Why do people like taking photos?","How has the smartphone changed photography?","Do you think people take too many photos today?","Is photography a real form of art?","Will people still print photos in the future?"],"v":1},{"id":"p3-08","t":"Time-wasting activities","s":"27","q":["What activities do people often waste time on?","Is spending time on social media always a waste of time?","How can parents stop children from wasting time?","Do you think adults waste more time than children?","Is it sometimes good to do nothing?"],"v":1},{"id":"p3-09","t":"Money management","s":"27","q":["Why is it important to save money?","Should children learn about money at school?","Why do some people find it hard to save money?","Is it better to save money or to spend it on experiences?","How has online shopping changed the way people spend money?"],"v":1},{"id":"p3-10","t":"Services","s":"27","q":["What makes customer service good?","Why do some companies give better service than others?","Do people complain more about bad service now than before?","Will machines and robots replace people in customer service?","Is good service more important than a low price?"],"v":1},{"id":"p3-11","t":"Courses","s":"27","q":["What kinds of courses are popular in your country?","Is it better to study online or in a classroom? Why?","Why do adults take short courses?","Should companies pay for their workers to take courses?","What makes a course really useful?"],"v":1},{"id":"p3-12","t":"Skills","s":"27","q":["Which skills are most important for young people today?","Is it better to learn skills at school or at home?","Are practical skills becoming less important?","Which skills will be needed in the future?","Do people learn new skills faster when they are young?"],"v":1},{"id":"p3-13","t":"Gift-giving","s":"27","q":["On what occasions do people give gifts in your country?","Is it better to give money or a gift? Why?","Do people spend too much money on gifts nowadays?","Why do some people find it hard to choose a gift?","Are handmade gifts more valuable than bought ones?"],"v":1},{"id":"p3-14","t":"Losing and finding things","s":"27","q":["What kinds of things do people often lose?","Why do some people lose things more often than others?","What should people do if they find something that belongs to someone else?","How has technology helped people find lost things?","Are young people more careless with their things than older people?"],"v":1},{"id":"p3-15","t":"Housing","s":"26","q":["What kinds of homes are popular in your country?","Is it better to rent a home or to buy one?","Why are homes so expensive in big cities?","What will homes be like in the future?","Should the government help young people buy homes?"]},{"id":"p3-16","t":"Cities","s":"26","q":["Why do people move to big cities?","What problems do big cities have?","How can cities be made better places to live?","Is it better to visit a city or to live in one?","Will cities be bigger or smaller in the future?"],"v":1},{"id":"p3-17","t":"Water sports and transport","s":"26","q":["Are water sports popular in your country?","Why do people enjoy activities on rivers and lakes?","Is water transport still important today?","Should children learn to swim at school?","How can we keep rivers and lakes clean?"]},{"id":"p3-18","t":"Language","s":"26","q":["Why do people learn foreign languages?","What is the best age to start learning a language?","Will English always be the most important international language?","Can technology replace language learning?","Why do some people learn languages faster than others?"]},{"id":"p3-19","t":"Raising kids","s":"26","q":["What is the most important thing parents should teach their children?","Should parents be strict with their children?","How is raising children today different from the past?","Who has more influence on children, parents or friends?","Should children be punished when they behave badly?"],"v":1},{"id":"p3-20","t":"Relaxation","s":"26","q":["How do people in your country usually relax?","Why do some people find it hard to relax?","Do you need to spend a lot of money to have a good time?","Is it better to relax alone or with others?","Do young and old people relax in different ways?"]},{"id":"p3-21","t":"Organization","s":"26","q":["Why are some people more organised than others?","Is it important to plan events carefully? Why?","What skills does a person need to organise a big event?","Do you think being organised helps people succeed at work?","Are people today more or less organised because of technology?"],"v":1},{"id":"p3-22","t":"Traffic jams","s":"26","q":["Why are there so many traffic jams in big cities?","How can governments reduce traffic?","Should people be encouraged to use public transport? How?","Will traffic be better or worse in the future?","How do traffic jams affect people's lives?"]},{"id":"p3-23","t":"Goals","s":"26","q":["Why is it important to set goals?","Should parents set goals for their children?","Is it better to have short-term or long-term goals?","Why do some people give up on their goals?","How do people's goals change as they get older?"],"v":1},{"id":"p3-24","t":"Challenges","s":"26","q":["What challenges do young people face today?","Is it good for children to face challenges?","Why do some people enjoy difficult challenges?","How can teamwork help people deal with challenges?","Are challenges at work different from challenges at school?"]},{"id":"p3-25","t":"Technology","s":"26","q":["How has technology changed people's daily lives?","Will robots and artificial intelligence take people's jobs?","Do older people find it hard to use new technology? Why?","Which inventions have been the most important in the last fifty years?","Can people become too dependent on technology?"]},{"id":"p3-26","t":"Problem-solving","s":"26","q":["Why are some people better at solving problems than others?","Should schools teach problem-solving skills? How?","Is it better to solve problems alone or with other people?","Do people ask others for help less often than in the past?","What kinds of problems do young people usually face?"]},{"id":"p3-27","t":"Changing your opinion","s":"26","q":["Why do people change their opinions?","Is it a good thing to change your mind? Why?","Who influences young people's opinions the most?","Should we always listen to other people's opinions before deciding?","How does the media affect people's opinions?"],"v":1},{"id":"p3-28","t":"Relocation","s":"26","q":["Why do people move to a new home?","What are the difficulties of moving to a new place?","Is it easier for children or adults to move to a new area?","Do people move more often now than in the past?","How can people get used to a new neighbourhood?"]},{"id":"p3-29","t":"Spending time","s":"26","q":["Do you think it is better to spend time alone or with other people?","Do people spend less time with their families nowadays? Why?","How has technology changed the way friends spend time together?","Why do some people prefer to be alone?","Do young people and old people spend their free time differently?"],"v":1},{"id":"p3-30","t":"Free things","s":"26","q":["Do people value free things less than things they pay for?","Why do people like getting things for free?","Why do some companies give things away for free?","Should we trust offers that say \"free\"?","Will there be more or fewer free services in the future?"]},{"id":"p3-31","t":"Movies","s":"27","q":["What kinds of films are popular in your country?","Is it better to watch films at home or in the cinema?","Why are some films more successful than others?","Can people learn useful lessons from films?","Do films influence how young people behave?"],"v":1},{"id":"p3-32","t":"Concentration","s":"26","q":["Why is concentration important?","Why do many people find it hard to concentrate today?","Is it easier for some people to concentrate than others? Why?","How will technology affect people's concentration in the future?","What can people do to improve their concentration?"]},{"id":"p3-33","t":"Working abroad","s":"26","q":["Why do people go to work in other countries?","What problems can people have when they work abroad?","How can a country benefit when people come back from working abroad?","What are the advantages of working with people from other cultures?","Will working from home replace moving abroad for work?"]},{"id":"p3-34","t":"Family","s":"26","q":["Who should take care of old people, their families or the state?","Do parents put too much pressure on their children?","Is it common for children to choose the same job as their parents?","Should young people listen more to their friends or to their family?"]},{"id":"p3-35","t":"Famous people","s":"26","q":["Who are the most famous people in your country?","What are the advantages and disadvantages of being famous?","Why do teenagers copy famous people?","Is it easier to become famous today than in the past?","Do famous people have a responsibility to be good role models?"],"v":1},{"id":"p3-36","t":"Learning new things","s":"26","q":["Do children or adults learn new things more easily?","Is talent something people are born with, or can it be developed?","Does technology help people learn, or does it distract them?","Who is more important for a child's learning, parents or teachers?"]},{"id":"p3-37","t":"Countryside","s":"26","q":["Why do young people leave the countryside for cities?","What can governments do to improve life in rural areas?","Are people happier in the countryside or in the city?","What problems do people in rural areas face?"]},{"id":"p3-38","t":"Medicine","s":"26","q":["Why do many children want to become doctors?","Should everyone learn basic biology and first aid?","What makes a good doctor or nurse?","Which medical jobs will be most needed in the future?","Should medical treatment be free for everyone?"]},{"id":"p3-39","t":"Repairing things","s":"26","q":["What kinds of things are easy to repair?","Were things made better in the past than they are now?","Why do some companies make products that break easily?","Why do people throw things away instead of repairing them?","Should schools teach children how to repair things?"]},{"id":"p3-40","t":"Gifts","s":"26","q":["What gifts are popular with young people?","Is the price of a gift important?","Do people in your country give gifts at work?","How has gift-giving changed in recent years?","Do you think children receive too many gifts?"]},{"id":"p3-41","t":"Outdoor place","s":"26","q":["What outdoor places are popular in your city?","Are parks more important than tall buildings in a city?","What kinds of parks are the most useful for people?","How will people spend time outdoors in the cities of the future?"],"v":1},{"id":"p3-42","t":"Inspiration","s":"26","q":["What makes someone a good leader?","Why are some leaders able to inspire people?","Who can inspire children more, teachers or parents?","Where do young people find inspiration today?","Can failure inspire people to do better?"]},{"id":"p3-43","t":"Boredom","s":"26","q":["When do people usually get bored?","What can people do to avoid boredom?","What kinds of jobs are boring?","Why do some people stay in boring jobs?","Can boredom ever be a good thing?"]},{"id":"p3-44","t":"Traditional product","s":"26","q":["What traditional products is your country known for?","Are young people interested in traditional products?","How does globalisation affect traditional products?","How can traditional products be protected for the future?"]},{"id":"p3-45","t":"Communication","s":"26","q":["What are the advantages and disadvantages of email and messaging?","How do people communicate at work nowadays?","Will people stop writing letters by hand in the future?","Is face-to-face communication still important? Why?"]},{"id":"p3-46","t":"Celebrity endorsement","s":"26","q":["Why do companies use famous people in their advertisements?","What are the problems with celebrity advertisements?","Should some kinds of advertisements be limited or banned?","Do advertisements make people buy things they do not need?"]},{"id":"p3-47","t":"Skyscrapers","s":"26","q":["What kinds of buildings are common in your city?","Why do people like visiting historic buildings?","Should old buildings be protected or replaced with new ones?","Is it more important for a building to look good or to be useful?","What will buildings look like in the future?"]},{"id":"p3-48","t":"Waking early","s":"26","q":["Why do many young people go to bed late?","How can people develop better sleeping habits?","Is it better to study in the morning or at night?","How does technology affect people's sleep?"]},{"id":"p3-49","t":"Sky and clouds","s":"27","q":["Should children learn about the sky and the weather at school?","How was the sky different a hundred years ago?","Why do people enjoy watching the clouds or the stars?","Why do many people like watching sunsets and sunrises?"],"v":1}]};
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls={get:k=>{try{return localStorage.getItem(ST+k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(ST+k):localStorage.setItem(ST+k,v)}catch(e){}}};
if(ls.get('dark')==='1')document.body.classList.add('dark');
let S=null;try{S=JSON.parse(ls.get('session')||'null')}catch(e){}
let Q=null;          /* the day's state from the server: {on, lim:{s1,s2,s3,sfull}, used:{…}} */
let HIST=[];         /* the student's checks, newest first: {type, r, at} */
const MODES={
  full:{n:'To‘liq imtihon',k:'sfull'},
  '1':{n:'Part 1',d:'Tanishuv savollari',k:'s1'},
  '2':{n:'Part 2',d:'Kartochka, 2 daqiqa',k:'s2'},
  '3':{n:'Part 3',d:'Muhokama',k:'s3'}};
const CRIT=[['fluency','Fluency & Coherence','Ravonlik'],['vocabulary','Lexical Resource','Lug‘at'],['grammar','Range & Accuracy','Grammatika'],['pronunciation','Pronunciation','Talaffuz']];
/* answer limits (seconds): an answer stops by itself at its limit; the student can finish earlier */
const LIM={p1:40,p2prep:60,p2:120,p3:60};
const say=()=>ls.get('sp:say')!=='0';   /* the examiner voice: on unless the student turned it off */

function toast(m,ms){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),ms||2600)}
function view(html){const a=$('#app');a.innerHTML=html;a.classList.remove('fx');void a.offsetWidth;a.classList.add('fx');scrollTo(0,0)}
function room(on){document.body.classList.toggle('room',!!on)}
function backTo(fn){const b=$('#backBtn'),h=$('#homeBtn');if(fn){b.classList.remove('hide');h.classList.add('hide');b.onclick=fn}else{b.classList.add('hide');h.classList.remove('hide');b.onclick=null}}
const api=(a,ms)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms||20000);return fetch(CLOUD_URL+'?'+new URLSearchParams({action:a,id:S.uid,t:S.t}),{signal:c.signal}).then(r=>r.json()).catch(()=>null).finally(()=>clearTimeout(t))};
/* IELTS rounding of the average of four bands: x.25 goes up to x.5, x.75 up to the next whole band */
function ieltsRound(v){const f=Math.floor(v),d=v-f;return d<.25?f:d<.75?f+.5:f+1}
const fmtBand=b=>(Math.round(b*2)/2).toFixed(b%1?1:0);
const mmss=s=>{s=Math.max(0,Math.floor(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const FACE=`<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/><path d="M19 20c0 1.5-2 2-5 2"/></svg>`;

/* ---------------- start ---------------- */
async function boot(){
  backTo(null);room(false);
  if(!S||!S.uid||!S.t){view(`<h1>IELTS Speaking AI</h1><div class="card"><p>Speaking AI’dan foydalanish uchun avval akkauntingizga kiring.</p><div class="btns"><a class="btn" href="./#/login">Kirish</a></div></div>`);return}
  const [q,h]=await Promise.all([api('iaiq'),api('iaih')]);
  if(!q){view(`<h1>IELTS Speaking AI</h1><div class="card"><p>Internet yo‘q yoki server javob bermadi.</p><div class="btns"><button class="btn" onclick="boot()">Qayta urinish</button></div></div>`);return}
  if(q.ok===false&&q.error==='auth'){ls.set('session',null);view(`<h1>IELTS Speaking AI</h1><div class="card"><p>Kirish muddati tugagan. Qayta kiring.</p><div class="btns"><a class="btn" href="./#/login">Kirish</a></div></div>`);return}
  Q=q.ok?q:{on:false,lim:{},used:{}};
  HIST=h&&h.ok?groupHist(h.checks||[]):[];
  home();
}
/* the server keeps one row per part (newest first); the parts of one full mock (same mock id) become one entry, once all three are there */
function groupHist(rows){
  const out=[],mocks={};
  rows.forEach(c=>{if(!c||!c.r)return;
    if(c.mock){(mocks[c.mock]=mocks[c.mock]||{at:c.at,rows:[]}).rows.push(c);if(mocks[c.mock].rows.length===1)out.push({mock:c.mock})}
    else out.push(c)});
  return out.map(c=>{if(!c.mock)return c;const m=mocks[c.mock],ps=m.rows.slice().sort((a,b)=>String(a.r.part).localeCompare(String(b.r.part)));
    if(ps.length<3)return null;
    return {type:'full',at:m.at,r:combine({mockId:c.mock,parts:ps.map(p=>({res:p.r,items:[]}))})}}).filter(Boolean);
}
function leftOf(k){const l=(Q.lim||{})[k],u=(Q.used||{})[k]||0;return l==null?null:Math.max(0,l-u)}
const typeOf=r=>r&&r.part==='full'?'full':'s'+(r&&r.part);
function home(){
  backTo(null);room(false);if(RUN)RUN=null;
  const off=!Q.on,lf=leftOf('sfull');
  const tile=id=>{const m=MODES[id],left=leftOf(m.k),dis=off||left===0;
    return `<button class="mode tile" type="button" data-m="${id}"${dis?' disabled':''}><i class="ic">P${id}</i><b>${m.n}</b><small>${m.d}</small><span class="left">${left==null?'':`<i>${left}</i> qoldi`}</span></button>`};
  const hist=HIST.slice(0,12).map((c,i)=>{const r=c.r||{},p=String(c.type||'');
    const nm=p==='full'?'To‘liq imtihon':'Part '+(r.part||p.replace(/^s/,''));
    return `<button class="hrow" type="button" data-h="${i}"><span class="bd">${r.band!=null?fmtBand(r.band):'–'}</span><span><b>${esc(nm)}</b><small>${new Date(c.at).toLocaleString('uz-UZ',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}${r.topic?' · '+esc(r.topic):''}</small></span></button>`}).join('');
  view(`<div class="hero"><div class="k">AI ekzaminator</div><h1>IELTS Speaking</h1>
      <p>Ekzaminator savol beradi, siz gapirasiz — AI band, 4 mezon bo‘yicha baho va batafsil izoh beradi.</p>
      <div class="row"><div class="chip"><b>11–14</b><small>daqiqa</small></div><div class="chip"><b>3</b><small>qism</small></div><div class="chip"><b>${lf==null?'–':lf}</b><small>bugun qoldi</small></div></div>
      <div class="bank" role="radiogroup" aria-label="Mavzular"><button type="button" role="radio" data-b="new"><b>Yangi mavsum</b><small>Hozirgi mavzular · haqiqiy ovoz</small></button><button type="button" role="radio" data-b="old"><b>Oldingi mavsum</b><small>Eski mavzular · oddiy ovoz</small></button></div>
      <button class="mode big" type="button" data-m="full"${off||lf===0?' disabled':''}>▶&nbsp; To‘liq imtihonni boshlash${lf==null?'':` <span class="left"><i>${lf}</i> qoldi</span>`}</button></div>
    ${off?`<div class="note warn">Speaking AI hozircha yoqilmagan. Ustoz yoqqanidan keyin shu yerda ishlaydi.</div>`:''}
    <div class="parts">${tile('1')}${tile('2')}${tile('3')}</div>
    ${hist?`<div class="card"><h2>Natijalarim</h2><div class="hist">${hist}</div></div>`:''}
    <div class="card"><h2>Maslahatlar</h2><ul class="tips"><li>Tinch joyda, telefonni og‘zingizdan 20–30 sm uzoqlikda ushlang.</li><li>Har bir savolga to‘liq javob bering: fikr + sabab + misol.</li><li>Ekzaminator savolni o‘qib bo‘lgach, yozuv o‘zi boshlanadi. Javob tugagach qizil tugmani bosing.</li><li>Yozuv paytida ekranni o‘chirmang va boshqa ilovaga o‘tmang.</li></ul>
      <label class="set"><input type="checkbox" id="sayOn"${say()?' checked':''}> Ekzaminator savollarni ovoz chiqarib o‘qiydi</label></div>`);
  document.querySelectorAll('.mode').forEach(b=>b.onclick=()=>{if(!b.disabled)start(b.dataset.m)});
  document.querySelectorAll('.hrow').forEach(b=>b.onclick=()=>{const i=+b.dataset.h,c=HIST[i],prev=HIST.slice(i+1).find(x=>x.type===c.type);showResult(c.r,()=>home(),prev&&prev.r)});
  $('#sayOn').onchange=e=>ls.set('sp:say',e.target.checked?'1':'0');
  const bk=()=>document.querySelectorAll('.bank button').forEach(b=>{const on=b.dataset.b===bank();b.classList.toggle('on',on);b.setAttribute('aria-checked',on)});
  document.querySelectorAll('.bank button').forEach(b=>b.onclick=()=>{ls.set('sp:bank',b.dataset.b);bk()});bk();
}

/* ---------------- the question sets (a set is not repeated until the student has seen all of that part) ---------------- */
function pick(list,key,filter){
  const k='sp:seen:'+key;let seen=[];try{seen=JSON.parse(ls.get(k)||'[]')}catch(e){}if(!Array.isArray(seen))seen=[];
  const all=list.map((x,i)=>i).filter(i=>!filter||filter(list[i]));
  let fresh=all.filter(i=>seen.indexOf(list[i].id)<0);if(!fresh.length){seen=seen.filter(id=>!all.some(i=>list[i].id===id));fresh=all}
  const i=fresh[Math.floor(Math.random()*fresh.length)];ls.set(k,JSON.stringify(seen.concat([list[i].id])));return list[i];
}
const four=q=>{const a=q.slice(0,5);while(a.length>4)a.splice(1+Math.floor(Math.random()*(a.length-1)),1);return a};   /* keep the first, drop at random */
/* the two topic choices: "new" = always-used + this season (27), voiced by a real examiner voice (audio/sp/*.mp3);
   "old" = always-used + last season (26), read by the browser's own voice */
const bank=()=>ls.get('sp:bank')==='old'?'old':'new';
const inBank=s=>s==='a'||s===(bank()==='old'?'26':'27');
const P3NEW=new Set(BANK.p2.filter(c=>c.s==='27'&&c.p3).map(c=>c.p3));
const pickIn=(list,key,f)=>{const ok=list.filter(f);return pick(ok.length?ok:list,key)};   /* never empty: falls back to the whole list */
const steps=(t,lim)=>four(t.q).map(q=>({q,rec:lim,au:t.v?t.id+'-'+(t.q.indexOf(q)+1)+'.mp3':''}));
function p1Set(){const t=pickIn(BANK.p1,'1',x=>inBank(x.s));return {part:'1',topic:t.t,steps:steps(t,LIM.p1)}}
const cardName=t=>{t=t.replace(/^Describe\s+/,'').replace(/[.]$/,'').replace(/,.*$/,'');return t.charAt(0).toUpperCase()+t.slice(1)};
function p2Set(linked){const c=pickIn(BANK.p2,'2',x=>x.s===(bank()==='old'?'26':'27')&&(!linked||x.p3));return {part:'2',topic:cardName(c.t),card:c,steps:[{q:c.t+' You should say: '+c.pts.join('; ')+'; '+c.ex,prep:LIM.p2prep,rec:LIM.p2,card:1}]}}
function p3Set(topic){const t=(topic&&BANK.p3.find(x=>x.t===topic))||pickIn(BANK.p3,'3',x=>bank()==='old'?x.s!=='27':x.s==='27'||P3NEW.has(x.t));return {part:'3',topic:t.t,steps:steps(t,LIM.p3)}}

/* ---------------- the microphone (copied from Multi-Level AI Speaking, mashq.html, with its iPhone and screen-lock fixes) ---------------- */
let SPS=null;
function spIOS(){const ua=navigator.userAgent||'';return /iPhone|iPad|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
/* 16.12.2026: iPhone. The IELTS home's tap sounds put this tab in the 'ambient' sound type, and in 'ambient' an iPhone refuses the
   microphone (InvalidStateError "AudioSession category is not compatible with audio capture"; WebKit 218815; Multi-Level §49).
   This page uses the tab's normal type ('auto') and gives the old type back when the student leaves, so the home's sounds stay
   as they were. No navigator.audioSession (Android, computers, older iPhones): nothing happens. */
let SPAS=null;
function spAS(on){try{const s=navigator.audioSession;if(!s)return;
  if(on){if(s.type!=='auto'&&s.type!=='play-and-record'){if(SPAS===null)SPAS=s.type;s.type='auto'}}
  else if(SPAS!==null){if(s.type==='auto')s.type=SPAS;SPAS=null}}catch(e){}}
spAS(true);addEventListener('pageshow',()=>spAS(true));addEventListener('pagehide',()=>spAS(false));
async function spMic(){if(SPS&&SPS.active&&!(spIOS()&&SPS.getAudioTracks().some(t=>t.muted)))return SPS;if(SPS)spMicOff();
  if(spIOS())try{speechSynthesis.cancel()}catch(e){}
  spAS(true);SPS=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});return SPS}
function spMicOff(){try{if(SPS)SPS.getTracks().forEach(t=>t.stop())}catch(e){}SPS=null}
addEventListener('pagehide',spMicOff);
let SPW=null,SPWon=false,SPhid=false;
function spWake(on){SPWon=on;if(!on){const l=SPW;SPW=null;try{if(l)l.release().catch(()=>{})}catch(e){}return}
  if(SPW||!navigator.wakeLock||document.hidden)return;
  try{navigator.wakeLock.request('screen').then(l=>{if(!SPWon||SPW){l.release().catch(()=>{});return}SPW=l;l.addEventListener('release',()=>{if(SPW===l)SPW=null})}).catch(()=>{})}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)SPhid=true;else if(SPWon)spWake(true)});
addEventListener('pagehide',()=>spWake(false));
function spMicErr(e){
  const ua=navigator.userAgent||'',pad=/iPad/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(!pad&&!/iPhone|iPod/.test(ua))return 'Mikrofonga ruxsat berilmadi. Manzil satridagi 🔒 belgisini bosib, mikrofonga ruxsat bering va qayta urinib ko‘ring.';
  const dev=pad?'iPad':'iPhone',inapp=!/Safari\//.test(ua),app=inapp?'Safari':/CriOS/.test(ua)?'Chrome':/FxiOS/.test(ua)?'Firefox':/EdgiOS/.test(ua)?'Edge':'Safari';
  const st=(inapp?['Bu sahifani Safari’da oching: ilova ichidagi brauzer mikrofonni bermasligi mumkin.']:[]).concat([
    `${app}’ni to‘liq yoping (ochiq ilovalar ro‘yxatida uni yuqoriga surib yuboring), keyin qayta ochib, yana urinib ko‘ring. Mikrofon so‘ralsa, «Allow»ni bosing.`,
    app==='Safari'?'Yana chiqsa: Settings → Apps → Safari → Microphone → «Ask»ni tanlang (eski iOS’da: Settings → Safari → Microphone).'
      :`Yana chiqsa: Settings → Apps → ${app} → Microphone tugmasini yoqing (eski iOS’da: Settings → ${app} → Microphone).`,
    `Baribir chiqsa: ${dev}’ni o‘chirib-yoqing va qayta urinib ko‘ring.`]);
  return `<b>${dev} mikrofonni ochmadi.</b> Shularni ketma-ket bajaring:${st.map((s,i)=>`<br>${i+1}) ${s}`).join('')}`+
    (e&&(e.name||e.message)?`<br><small style="opacity:.75">Xato kodi: ${esc(e.name)}${e.message?' · '+esc(e.message):''}</small>`:'');
}
function spRec(stream){
  const t=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'].find(x=>window.MediaRecorder&&MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(x));
  const mr=new MediaRecorder(stream,t?{mimeType:t}:undefined),ch=[],t0=Date.now();mr.ondataavailable=e=>{if(e.data&&e.data.size)ch.push(e.data)};mr.start(250);
  return {stop:()=>new Promise(res=>{mr.onstop=()=>res({blob:new Blob(ch,{type:mr.mimeType||t||'audio/webm'}),sec:(Date.now()-t0)/1000});try{mr.stop()}catch(e){res({blob:new Blob(ch),sec:0})}})};
}
async function spWav(blob){   // any recorded format → 16 kHz mono 16-bit WAV (base64) + loudness
  const AC=window.AudioContext||window.webkitAudioContext,ac=new AC(),ab=await blob.arrayBuffer();
  const buf=await new Promise((ok,no)=>{const p=ac.decodeAudioData(ab,ok,no);if(p&&p.then)p.then(ok,no)});try{ac.close()}catch(e){}
  const OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext,off=new OAC(1,Math.max(1,Math.ceil(buf.duration*16000)),16000);
  const src=off.createBufferSource();src.buffer=buf;src.connect(off.destination);src.start(0);const d=(await off.startRendering()).getChannelData(0);
  let sq=0,pk=0;for(let i=0;i<d.length;i++){sq+=d[i]*d[i];const a=Math.abs(d[i]);if(a>pk)pk=a}
  const rms=Math.sqrt(sq/Math.max(1,d.length)),gain=pk>0&&pk<.5?Math.min(4,.5/pk):1;
  const dv=new DataView(new ArrayBuffer(44+d.length*2)),w=(o,s)=>{for(let i=0;i<s.length;i++)dv.setUint8(o+i,s.charCodeAt(i))};
  w(0,'RIFF');dv.setUint32(4,36+d.length*2,true);w(8,'WAVE');w(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);
  dv.setUint32(24,16000,true);dv.setUint32(28,32000,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);w(36,'data');dv.setUint32(40,d.length*2,true);
  for(let i=0;i<d.length;i++){const v=Math.max(-1,Math.min(1,d[i]*gain));dv.setInt16(44+i*2,v<0?v*0x8000:v*0x7FFF,true)}
  const wav=new Blob([dv],{type:'audio/wav'});const b64=await new Promise(ok=>{const fr=new FileReader();fr.onload=()=>ok(String(fr.result).split(',')[1]||'');fr.readAsDataURL(wav)});
  return {b64,sec:buf.duration,rms,url:URL.createObjectURL(wav)};
}
/* the free voice: the most natural British (then any English) voice this phone or computer has.
   The list often arrives a moment after the page loads, so it is read again when it changes. */
let SPV=null;
function spVoice(){if(SPV)return SPV;let vs=[];try{vs=speechSynthesis.getVoices()||[]}catch(e){}if(!vs.length)return null;
  const gb=vs.filter(v=>/^en[-_]GB/i.test(v.lang)),en=vs.filter(v=>/^en/i.test(v.lang)),has=(l,re)=>l.find(v=>re.test(v.name));
  SPV=has(gb,/(Sonia|Libby|Maisie|Ryan|Thomas).*Natural/i)||has(gb,/Natural|Neural|Online/i)||has(gb,/Google UK English Female/i)||has(gb,/Serena|Kate|Stephanie|Martha/i)
    ||has(gb,/Google/i)||has(en,/Natural|Neural|Online/i)||gb[0]||has(en,/Google US English/i)||en[0]||null;return SPV}
try{speechSynthesis.getVoices();speechSynthesis.addEventListener('voiceschanged',()=>{SPV=null;spVoice()})}catch(e){}
/* the real examiner voice: one recorded file per line (audio/sp/). One player for the whole page, so that phones that
   allow sound only after a tap keep allowing it (it is woken up on the "Boshlash" tap). Returns false when the file can't play. */
const AU=new Audio();AU.preload='auto';let AUstop=null;
function auWake(){try{AU.muted=true;AU.src='audio/sp/x-thanks.mp3';const p=AU.play();if(p&&p.then)p.then(()=>{AU.pause()}).catch(()=>{})}catch(e){}}
function spPlay(file,text,onWord){if(spIOS())spMicOff();return new Promise(res=>{let done=false,tm=null,to=null,cap=null;const n=text.split(/\s+/).filter(Boolean).length;
  const fin=ok=>{if(done)return;done=true;clearInterval(tm);clearTimeout(to);clearTimeout(cap);AU.onended=AU.onerror=AU.onplaying=null;AUstop=null;if(ok&&onWord)onWord(1e9);res(ok)};
  AUstop=()=>{try{AU.pause()}catch(e){}fin(true)};
  if(onWord)tm=setInterval(()=>{if(AU.duration>0)onWord(Math.min(n,Math.ceil(AU.currentTime/AU.duration*n+.2)))},120);
  to=setTimeout(()=>{try{AU.pause()}catch(e){}fin(false)},6000);   /* not started in 6 s (no internet): the free voice reads it */
  AU.onplaying=()=>{clearTimeout(to);cap=setTimeout(()=>fin(true),Math.max(15000,(AU.duration||0)*1000+3000))};
  AU.onended=()=>fin(true);AU.onerror=()=>fin(false);
  try{AU.pause();AU.muted=false;AU.src='audio/sp/'+file;const p=AU.play();if(p&&p.catch)p.catch(()=>fin(false))}catch(e){fin(false)}})}
/* says one examiner line: the recorded file when there is one, otherwise (or if it fails) the free voice */
async function voice(text,file,onWord){if(file&&await spPlay(file,text,onWord))return;if(RUN&&RUN.stop)return;return spSay(text,onWord)}
function spStop(){try{speechSynthesis.cancel()}catch(e){}if(AUstop)AUstop()}
/* the examiner's voice. onWord(n) gets how many words have been said, for the live subtitles */
function spSay(t,onWord){if(spIOS())spMicOff();return new Promise(res=>{let done=false,tm=null;const fin=()=>{if(!done){done=true;clearInterval(tm);if(onWord)onWord(1e9);res()}};try{if(!window.speechSynthesis)return fin();speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(t),v=spVoice();u.lang=v?v.lang:'en-GB';u.rate=.9;if(v)u.voice=v;
  if(onWord){let bnd=false;const t0=Date.now(),n=t.split(/\s+/).length;
    u.onboundary=e=>{if(e.name&&e.name!=='word')return;bnd=true;onWord(t.slice(0,e.charIndex).split(/\s+/).filter(Boolean).length+1)};
    u.onstart=()=>{tm=setInterval(()=>{if(!bnd)onWord(Math.min(n,Math.ceil((Date.now()-t0)/330)))},120)}}
  u.onend=u.onerror=fin;speechSynthesis.speak(u);setTimeout(fin,Math.min(20000,1500+t.length*90))}catch(e){fin()}})}
/* the live sound wave while recording, so the student sees the microphone hears them */
function meter(stream,wave){try{const AC=window.AudioContext||window.webkitAudioContext,ac=new AC(),an=ac.createAnalyser();an.fftSize=256;an.smoothingTimeConstant=.6;ac.createMediaStreamSource(stream).connect(an);
  const bars=[...wave.children],n=bars.length,d=new Uint8Array(an.frequencyBinCount),td=new Uint8Array(an.fftSize);let on=true,lv=0;
  (function loop(){if(!on)return;an.getByteFrequencyData(d);an.getByteTimeDomainData(td);
    let m=0;for(const x of td)m=Math.max(m,Math.abs(x-128));lv=Math.max(Math.min(1,m/60),lv*.85);   /* how loud: rises at once, falls smoothly */
    for(let j=0;j<n;j++){const k=Math.abs(j-(n-1)/2),f=d[1+Math.round(k*1.6)]/255,shape=1-k/(n*.62);bars[j].style.transform='scaleY('+Math.max(.06,Math.min(1,lv*shape*(.45+.75*f)))+')'}
    requestAnimationFrame(loop)})();
  return ()=>{on=false;try{ac.close()}catch(e){}}}catch(e){return ()=>{}}}

/* ---------------- running a mode ---------------- */
let RUN=null;   /* {mode, mockId, parts:[{set, items:[], res, err, sending}], k (part index), i (step index)} */
/* 16.12.2026: iPhone, once: before Safari's first "Allow?" the student learns to press «Allow», and (Safari) how to make it stop asking */
function micTip(mode){const ua=navigator.userAgent||'',saf=/Safari\//.test(ua)&&!/CriOS|FxiOS|EdgiOS/.test(ua);
  view(`<div class="card"><h2>Mikrofon</h2><p>Boshlaganingizda telefon mikrofonga ruxsat so‘raydi: <b>«Allow»</b>ni bosing.</p>${saf?`<div class="note info">Har safar so‘ramasligi uchun bir marta sozlang: Settings → Apps → Safari → Microphone → <b>«Allow»</b> (eski iOS’da: Settings → Safari → Microphone).</div>`:''}<div class="btns"><button class="btn" id="tipok">Tushunarli</button><button class="btn line" onclick="home()">Orqaga</button></div></div>`);
  $('#tipok').onclick=()=>{ls.set('sp:mictip','1');start(mode)}}
async function start(mode){
  room(true);
  if(!navigator.mediaDevices||!window.MediaRecorder){view(`<div class="card"><h2>Brauzer mos emas</h2><p>Bu brauzer ovoz yozishni qo‘llamaydi. Telefoningizda Chrome yoki Safari’da oching.</p><div class="btns"><button class="btn" onclick="home()">Orqaga</button></div></div>`);return}
  if(spIOS()&&ls.get('sp:mictip')!=='1'){micTip(mode);return}
  try{await spMic()}catch(e){view(`<div class="card"><h2>Mikrofon</h2><div class="note bad">${spMicErr(e)}</div><div class="btns"><button class="btn" onclick="start('${mode}')">Qayta urinish</button><button class="btn line" onclick="home()">Orqaga</button></div></div>`);return}
  let parts;
  if(mode==='full'){const p2=p2Set(true);parts=[p1Set(),p2,p3Set(p2.card.p3)]}
  else parts=[mode==='1'?p1Set():mode==='2'?p2Set(false):p3Set()];
  RUN={mode,mockId:mode==='full'?'m'+Date.now().toString(36)+Math.random().toString(36).slice(2,7):'',parts:parts.map(set=>({set,items:[],res:null,err:'',sending:false})),k:0,i:0,stop:false};
  backTo(()=>{if(confirm('Imtihonni to‘xtatasizmi? Yozilgan javoblar tekshirilmaydi.'))quit()});
  spWake(true);intro();
}
/* the recordings are only on this page: it asks before they are thrown away */
const lostQ=()=>'Chiqasizmi? Natijasi chiqmagan javoblaringiz o‘chadi'+(RUN.mode==='full'?', to‘liq imtihon natijasi chiqmaydi.':'.');
function leave(){const ps=RUN.parts;
  if(ps.some(p=>p.sending)?!confirm('Tekshiruv hali tugamadi. Chiqasizmi?'):ps.some(p=>p.res||p.items.some(heard))&&!confirm(lostQ()))return;
  quit()}
/* the logo is a link out of the page: while an exam is on it asks what «← Orqaga» asks; the browser asks by itself only while there are answers without a result */
$('.brand').onclick=e=>{const ask=$('#backBtn').onclick;if(!RUN||!ask||e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();ask();if(!RUN)location.href='./#/me'};
addEventListener('beforeunload',e=>{if(RUN&&RUN.parts.some(p=>!p.res&&p.items.some(heard))){e.preventDefault();e.returnValue=''}});
function quit(){if(RUN)RUN.stop=true;if(RUN&&RUN.cur)RUN.cur.abort();RUN=null;spWake(false);spMicOff();spStop();home()}
const PART_INFO={
  '1':['Part 1 · Suhbat','Ekzaminator o‘zingiz va kundalik hayotingiz haqida 4 ta savol beradi. Har biriga 2–4 gap bilan javob bering (20–30 soniya).'],
  '2':['Part 2 · Kartochka','Mavzu kartochkasi beriladi. 1 daqiqa tayyorlanasiz (qoralama yozish mumkin), keyin 1–2 daqiqa to‘xtamasdan gapirasiz.'],
  '3':['Part 3 · Muhokama','Ekzaminator mavzu bo‘yicha chuqurroq 4 ta savol beradi. Fikringizni sabab va misollar bilan asoslang (40–60 soniya).']};
const HINT={'1':'Shoshmang — sabab va misol bilan to‘liq javob bering','2':'Kartochkadagi hamma savolga to‘xtamasdan gapiring (1–2 daqiqa)','3':'Fikr + sabab + misol: 40–60 soniya'};
const HINTF={'1':'Sababini 1–2 gap bilan ayting','2':'Qisqa javob: 1–2 gap yetarli','3':'Fikringizni sabab yoki misol bilan chuqurlashtiring'};   // follow-up questions
/* the progress at the top: the three parts of a full mock, or the questions of one part */
function progHtml(){
  const R=RUN,P=R.parts[R.k],main=st=>st.filter(x=>!x.fu).length,n=main(P.set.steps),done=main(P.set.steps.slice(0,R.i)),frac=Math.min(1,done/n);
  const cur=Math.min(Math.max(1,done+(P.set.steps[R.i]&&P.set.steps[R.i].fu?0:1)),n);
  if(R.mode!=='full'){const lab='PART '+P.set.part+(P.set.part==='2'?'':` · ${cur}/${n}`);
    return `<div class="prog"><div class="on"><small>${lab}</small><div class="bar"><i style="width:${Math.max(4,frac*100)}%"></i></div></div></div>`}
  return `<div class="prog">${R.parts.map((p,j)=>{const m=main(p.set.steps),st=j<R.k?'done':j===R.k?'on':'';
    return `<div class="${st}"><small>PART ${p.set.part}${st==='on'&&p.set.part!=='2'?` · ${cur}/${m}`:''}</small><div class="bar"><i style="width:${j<R.k?100:j===R.k?Math.max(4,frac*100):0}%"></i></div></div>`}).join('')}</div>`}
function intro(){
  const P=RUN.parts[RUN.k],[n,d]=PART_INFO[P.set.part];
  view(`${progHtml()}<div class="intro"><div class="pn">P${P.set.part}</div><h2>${n}</h2><p>${d}</p>
    <div class="topic"><small>MAVZU</small><b>${esc(P.set.topic)}</b></div>
    <div class="btns"><button class="btn" id="go">Boshlash</button>${RUN.k===0?'<button class="btn line" id="other">Boshqa mavzu</button>':''}</div></div>`);
  $('#go').onclick=()=>{if(say()&&RUN.k===0)auWake();RUN.i=0;step()};
  const o=$('#other');if(o)o.onclick=()=>{const m=RUN.mode;RUN=null;start(m)};
}
/* the examiner asks: the voice reads the question, the words light up as they are said; "Qayta eshitish" reads it again */
const LINES={p1:["Hello. In this first part of the test, I'd like to ask you some questions about yourself.",'x-p1.mp3'],
  p2:["Now I'm going to give you a topic, and I'd like you to talk about it for one to two minutes. You have one minute to prepare. Here is your topic.",'x-p2.mp3'],
  p2go:["All right. Remember, you have one to two minutes for this. Please start speaking now.",'x-p2go.mp3'],
  p3:["Now let's discuss some more general questions related to this topic.",'x-p3.mp3'],
  end:["Thank you. That is the end of the speaking test.",'x-end.mp3']};
async function ask(text,who,au,pre,main){   /* main = the question before a follow-up that is asked again */
  const bub=t=>t.split(/\s+/).filter(Boolean).map(w=>`<span class="dim">${esc(w)}</span>`).join(' ');
  view(`${progHtml()}<div class="exm talk" id="exm"><div class="ring"></div><div class="ring r2"></div><div class="ring r3"></div><div class="face">${FACE}</div></div>
    ${main?`<div class="qsmall"><small>Savol</small>${esc(main)}</div>`:''}<div class="who" id="who">${who}</div><div class="bubble" id="bub">${bub(pre?pre[0]:text)}</div>
    <div class="hint">Savol tugashi bilan yozuv o‘zi boshlanadi</div><div class="again"><button type="button" id="sayq">🔊 Qayta eshitish</button></div>`);
  let sp=[...$('#bub').children];const lit=k=>sp.forEach((s,j)=>s.classList.toggle('dim',j>=k));
  let again=false,skip=false;$('#sayq').onclick=()=>{if(pre)skip=true;else again=true;spStop()};
  if(pre){await voice(pre[0],pre[1],lit);if(!RUN||RUN.stop)return;if(!skip)await new Promise(r=>setTimeout(r,350));
    pre=null;$('#bub').innerHTML=bub(text);sp=[...$('#bub').children]}
  do{again=false;lit(0);$('#exm').classList.add('talk');await voice(text,au,lit);if(!RUN||RUN.stop)return}while(again);
  lit(1e9);$('#exm').classList.remove('talk');$('#who').textContent='Endi siz gapirasiz';
  await new Promise(r=>setTimeout(r,500));
}
/* one question: (Part 2: the card and 1 minute to prepare) → recording until the limit or "finish" */
async function step(){
  if(!RUN||RUN.stop)return;
  const P=RUN.parts[RUN.k],s=P.set.steps[RUN.i];
  if(s.prep){
    const c=P.set.card;
    view(`${progHtml()}<div class="cuec"><div class="k">Part 2 · Kartochka</div><b>${esc(c.t)}</b><p>You should say:</p><ul>${c.pts.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><div class="ex">${esc(c.ex)}</div></div>
      <div class="prep"><div><div class="t" id="pt">${mmss(s.prep)}</div><small>tayyorgarlik</small></div><div class="bar"><i id="pbar"></i></div></div>
      <div class="who" id="who" style="margin-top:14px">${say()?'Ekzaminator gapirmoqda…':''}</div>
      <textarea class="pad" id="notes" placeholder="Qoralama: kalit so‘zlarni yozing (faqat siz ko‘rasiz, tekshirilmaydi)"></textarea>
      <div class="btns"><button class="btn wide" id="ready">Tayyorman — gapirishni boshlash</button></div>`);
    let early=false;$('#ready').onclick=()=>{early=true;spStop()};
    if(say())await voice(...LINES.p2);   /* the examiner does not read the card: the student reads it */
    if(!RUN||RUN.stop)return;
    const w=$('#who');if(w)w.textContent='';
    /* 16.12.2026, iPhone: the microphone opens again now, so Safari does not ask again after the preparation (it asks when nothing
       was recorded for about a minute; Multi-Level §44). A failure here is not shown: the answer's own spMic() tries again. */
    if(spIOS())spMic().then(()=>{if(!RUN||RUN.stop)spMicOff()}).catch(()=>{});
    if(!early)await countdown(s.prep,$('#ready'));
    if(!RUN||RUN.stop)return;
    const notes=($('#notes')||{}).value||'';
    view(`${progHtml()}<div class="cuec mini"><b>${esc(c.t)}</b><ul>${c.pts.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>${notes.trim()?`<div class="mynotes">${esc(notes)}</div>`:''}<div id="recbox"></div>`);
    if(say()){const w2=document.createElement('div');w2.className='who';w2.textContent='Ekzaminator gapirmoqda…';$('#recbox').before(w2);
      await voice(...LINES.p2go);if(!RUN||RUN.stop)return;w2.remove()}
  }else{
    const pre=RUN.i===0&&(P.set.part==='1'?LINES.p1:P.set.part==='3'?LINES.p3:null);
    if(say()){await ask(s.q,'Ekzaminator so‘ramoqda…',s.au,pre||null);if(!RUN||RUN.stop)return}
    view(`${progHtml()}<div class="qsmall"><small>${s.fu?'Qo‘shimcha savol':'Savol'}</small>${esc(s.q)}</div><div id="recbox"></div>`);
  }
  await record(s);
  if(!RUN||RUN.stop)return;
  if(s.prep&&say()){await voice('Thank you.','x-thanks.mp3');if(!RUN||RUN.stop)return}
  await followUp(P,s);
  if(!RUN||RUN.stop)return;
  RUN.i++;
  if(RUN.i<P.set.steps.length)return step();
  send(RUN.k);   /* this part is checked now, while the next one is recorded */
  RUN.k++;RUN.i=0;
  if(RUN.k<RUN.parts.length)return intro();
  waitAll();
}
/* like a real examiner (09.12.2026): after an answer the examiner may ask one follow-up about what was just said.
   Part 1: "Why?" after a short answer (once); Part 2: one rounding-off question after the long turn; Part 3: up to 2 deeper questions.
   The server decides from the answer's audio (iaif); slow or no answer within 10 s = no follow-up, the test simply goes on. */
const FU={'1':{max:1,rec:30},'2':{max:1,rec:30},'3':{max:2,rec:45}};
async function followUp(P,s){
  const part=P.set.part,it=P.items[P.items.length-1],F=FU[part];P.fuN=P.fuN||0;
  if(s.fu||!it||!it.a||it.quiet||P.fuN>=F.max)return;
  if(part==='1'&&it.sec>=15)return;          /* a full Part 1 answer already has its reason */
  if(part==='3'&&RUN.i>0&&P.set.steps[RUN.i-1].fu)return;   /* never two follow-ups in a row */
  view(`${progHtml()}<div class="exm" id="exm"><div class="ring"></div><div class="ring r2"></div><div class="ring r3"></div><div class="face">${FACE}</div></div>
    <div class="who" id="who">Ekzaminator tinglamoqda…</div>`);
  let fq='';
  try{const c=new AbortController(),t=setTimeout(()=>c.abort(),10000);
    const next=P.set.steps.slice(RUN.i+1).filter(x=>!x.fu).map(x=>x.q);
    const r=await fetch(CLOUD_URL,{method:'POST',body:JSON.stringify({action:'iaif',id:S.uid,t:S.t,part,topic:P.set.topic,q:s.prep?P.set.card.t:s.q,a:it.a,next}),signal:c.signal}).then(x=>x.json());
    clearTimeout(t);fq=r&&r.ok&&typeof r.fq==='string'?r.fq.trim():''}catch(e){}
  if(!RUN||RUN.stop||!fq)return;
  P.fuN++;P.set.steps.splice(RUN.i+1,0,{q:fq,rec:F.rec,au:'',fu:1});
}
function countdown(sec,btn){return new Promise(res=>{
  const t0=Date.now();let done=false;
  const fin=()=>{if(done)return;done=true;clearInterval(iv);res()};
  const iv=setInterval(()=>{if(!RUN||RUN.stop)return fin();const used=(Date.now()-t0)/1000,left=sec-used,t=$('#pt'),b=$('#pbar');if(!t)return fin();
    t.textContent=mmss(Math.ceil(left));b.style.width=Math.min(100,used/sec*100)+'%';if(left<=0)fin()},250);
  if(btn)btn.onclick=fin})}
/* recording one answer; the WAV is made right away (the blob is not kept) */
async function record(s,at){   /* at = the place of an empty answer that is recorded again */
  const box=$('#recbox'),P=RUN.parts[RUN.k];let stream;
  try{stream=await spMic()}catch(e){box.innerHTML=`<div class="note bad">${spMicErr(e)}</div><div class="btns"><button class="btn" id="again">Qayta urinish</button></div>`;
    await new Promise(r=>$('#again').onclick=r);return record(s,at)}
  SPhid=false;
  box.innerHTML=`<div class="wave" id="wave">${'<i></i>'.repeat(25)}</div><div class="time"><b id="tt">0:00</b><small>${mmss(s.rec)} dan · yozilmoqda</small></div><div class="tline" id="tl"><i></i></div>
    <div class="dock"><button class="stop" id="fin" type="button" disabled aria-label="Javobni tugatish"><i></i></button><b>Javobni tugatish</b><small>${(s.fu?HINTF:HINT)[P.set.part]}</small></div>`;
  const rec=spRec(stream),stopM=meter(stream,$('#wave')),t0=Date.now();
  await new Promise(res=>{let done=false;const fin=()=>{if(done)return;done=true;clearInterval(iv);res()};
    const iv=setInterval(()=>{if(!RUN||RUN.stop)return fin();const used=(Date.now()-t0)/1000,left=s.rec-used,tt=$('#tt'),tl=$('#tl');if(!tt)return fin();
      tt.textContent=mmss(used);tl.firstChild.style.width=Math.min(100,used/s.rec*100)+'%';tl.classList.toggle('end',left<=10);
      const b=$('#fin');if(b&&used>=3)b.disabled=false;if(left<=0)fin()},250);
    $('#fin').onclick=fin;RUN.cur={abort:fin}});
  stopM();const out=await rec.stop();
  if(!RUN||RUN.stop)return;
  box.innerHTML='<div class="saving"><div class="spin"></div>Javob tayyorlanmoqda…</div>';
  let w=null;try{w=await spWav(out.blob)}catch(e){}
  P.items[at==null?P.items.length:at]={q:s.q,a:w?w.b64:'',sec:Math.round(w?w.sec:out.sec),url:w?w.url:'',quiet:!w||w.rms<.003,hid:SPhid,fu:s.fu?1:0,st:s};
}
/* ---------------- checking ---------------- */
/* 25.12.2026: an answer without sound no longer stops its part: the screen names the question; the student records only it again, or sends the rest */
const heard=x=>!!x.a&&x.a.length>=1000,gaps=P=>P.items.map((x,i)=>heard(x)?-1:i).filter(i=>i>=0);
const qName=(P,x)=>x.st&&x.st.prep?'Kartochka':x.fu?'Qo‘shimcha savol':P.items.slice(0,P.items.indexOf(x)+1).filter(y=>!y.fu).length+'-savol';
/* a follow-up («Why?») says nothing alone: the question before it */
const mainQ=(P,x)=>{const m=x.fu&&P.items.slice(0,P.items.indexOf(x)).reverse().find(y=>!y.fu);return m?(m.st&&m.st.prep?P.set.card.t:m.q):''};
const gapCard=(P,k)=>{const g=gaps(P),all=g.length===P.items.length,one=g.length===1;
  return `<div class="card"><h2>Part ${P.set.part} · ovozi yozilmagan javob</h2><ul class="li">${g.map(i=>`<li><b>${qName(P,P.items[i])}:</b> ${mainQ(P,P.items[i])?esc(mainQ(P,P.items[i]))+' → ':''}${esc(P.items[i].st&&P.items[i].st.prep?P.set.card.t:P.items[i].q)}</li>`).join('')}</ul>
    <p>${one?'Faqat shu savolga':'Faqat shu savollarga'} qayta javob bering.${all?'':' Boshqa javoblaringiz shu sahifada turibdi: yuborilguncha sahifani yopmang.'}</p>
    <div class="btns"><button class="btn" type="button" data-redo="${k}">Qayta javob berish</button>${all?'':`<button class="btn line" type="button" data-skip="${k}">${one?'Usiz':'Ularsiz'} yuborish</button>`}</div></div>`};
async function redo(k){
  const run=RUN,P=run.parts[k];if(say())auWake();
  run.waiting=false;run.k=k;backTo(()=>{if(confirm(lostQ()))quit()});
  for(const i of gaps(P)){
    const s=P.items[i].st,c=P.set.card,m=mainQ(P,P.items[i]);run.i=Math.max(0,P.set.steps.indexOf(s));
    if(!s.prep&&say()){await ask(s.q,'Ekzaminator so‘ramoqda…',s.au,null,m);if(RUN!==run||run.stop)return}
    view(progHtml()+(s.prep?`<div class="cuec mini"><b>${esc(c.t)}</b><ul>${c.pts.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:`<div class="qsmall">${m?`<small>Savol</small>${esc(m)}<small style="margin-top:10px">Qo‘shimcha savol</small>`:`<small>${s.fu?'Qo‘shimcha savol':'Savol'}</small>`}${esc(s.q)}</div>`)+'<div id="recbox"></div>');
    await record(s,i);if(RUN!==run||run.stop)return;
  }
  P.sid='';run.k=run.parts.length;run.i=0;send(k);waitAll(true);
}
function skip(k){const P=RUN.parts[k];P.skip=(P.skip||0)+gaps(P).length;P.items=P.items.filter(heard);P.sid='';send(k)}
async function send(k){
  const P=RUN.parts[k],run=RUN,n=gaps(P).length;P.err='';
  if(n){P.sending=false;P.err=n===P.items.length?'empty':'gap';render();return}
  /* one attempt = one number: after a lost answer the saved check is found by it, never by similar questions */
  const again=!!P.sid;if(!again){P.sid='a'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);P.lost=false}
  P.sending=true;P.t0=Date.now();render();
  const items=P.items.map(x=>({q:x.q,a:x.a,sec:x.sec,fu:x.fu||0}));
  let r=P.lost?await savedTwin(P):null;if(RUN!==run)return;   /* the last answer was lost on the way: the history first */
  if(!r)try{const c=new AbortController(),t=setTimeout(()=>c.abort(),240000);
    r=await fetch(CLOUD_URL,{method:'POST',body:JSON.stringify({action:'iais',id:S.uid,t:S.t,part:P.set.part,mock:run.mockId,topic:P.set.topic,sid:P.sid,items}),signal:c.signal}).then(x=>x.json());clearTimeout(t)}
  catch(e){P.lost=true;r=await savedTwin(P)||{ok:false,error:'net'}}
  if(again&&r&&!r.ok&&r.error==='limit')r=await savedTwin(P)||r;   /* saved while this try was on its way */
  if(RUN!==run)return;
  P.sending=false;
  if(r&&r.ok){P.res=r.r;if(Q&&Q.used&&r.used)Q.used=r.used}else P.err=(r&&r.error)||'fail';
  if(P.err==='short'&&Array.isArray(r.empty)&&r.empty.length){r.empty.forEach(i=>{if(P.items[i])P.items[i].a=''});P.err=gaps(P).length===P.items.length?'empty':'gap'}
  render();
}
/* a long upload on a phone network can lose the answer although the server saved the check: then the history is asked once */
async function savedTwin(P){
  const [h,q]=await Promise.all([api('iaih',20000),api('iaiq')]);if(!h||!h.ok)return null;
  const want=P.items.map(x=>x.q).join('\n'),secs=P.items.map(x=>x.sec).join(',');
  const c=(h.checks||[]).find(c=>c.r&&c.r.sid?c.r.sid===P.sid:c.r&&c.r.part===P.set.part&&(c.r.qs||[]).join('\n')===want&&(c.r.secs||[]).join(',')===secs&&Date.now()-c.at<6*3600000);
  return c?{ok:true,r:c.r,used:q&&q.ok?q.used:null}:null;
}
const ERR={gap:'Ba’zi javoblarning ovozi yozilmadi.',net:'Internet uzildi. Sahifani yopmang va qayta yuboring.',busy:'AI hozir band. Bir daqiqadan so‘ng qayta yuboring.',
  limit:'Bugungi limit tugadi. Ertaga yana urinib ko‘ring.',off:'Speaking AI hozircha o‘chirilgan.',empty:'Ovoz yozilmadi: mikrofon jim bo‘lib qolgan.',
  short:'Javoblar juda qisqa yoki ovoz eshitilmadi.',long:'Yozuv juda katta. Javoblarni qisqaroq qiling.',auth:'Kirish muddati tugagan. Qayta kiring.',fail:'Tekshirib bo‘lmadi. Qayta yuboring.'};
const TIPS=['Part 3 da fikringizni «For example…» bilan misol bilan quvvatlash Ravonlik va Lug‘at bandini oshiradi.',
  'Part 1 da «Yes» yoki «No» bilan to‘xtamang: sabab va kichik misol qo‘shing.','Part 2 da kartochkadagi 4 ta savolning hammasiga javob bering — vaqt yetadi.',
  '«very good» o‘rniga «excellent», «really useful» kabi aniqroq so‘zlar Lug‘at bandini ko‘taradi.','Xato qilsangiz to‘xtamang: o‘zingizni tuzatib davom eting — bu Ravonlikka zarar qilmaydi.'];
function waitAll(more){if(!more&&say()&&RUN.mode==='full')voice(...LINES.end);RUN.waiting=true;RUN.tip=TIPS[Math.floor(Math.random()*TIPS.length)];render();
  const run=RUN,iv=setInterval(()=>{if(RUN!==run||!RUN.waiting)return clearInterval(iv);const o=$('#orb');if(o)paintOrb(o)},400)}
/* the progress circle: a finished part counts whole, a part being checked fills slowly (a typical check takes about 40 s) */
function pct(){const ps=RUN.parts;return Math.round(ps.reduce((a,p)=>a+(p.res?1:p.sending?Math.min(.9,(Date.now()-p.t0)/45000):0),0)/ps.length*100)}
function paintOrb(o){const p=pct();o.style.setProperty('--p',p);o.firstChild.textContent=p+'%'}
function render(){
  if(!RUN||!RUN.waiting)return;
  const ps=RUN.parts;
  if(ps.every(p=>p.res)){const run=RUN;spWake(false);spMicOff();const r=combine(run),type=run.mode==='full'?'full':'s'+run.parts[0].set.part;
    const prev=HIST.find(x=>x.type===type);HIST.unshift({type,r,at:Date.now()});RUN=null;showResult(r,()=>home(),prev&&prev.r);return}
  backTo(leave);
  const bad=ps.some(p=>p.err);
  view(`<div class="ck"><div class="orb" id="orb"><div></div></div><h2>${bad?'Tekshiruvda muammo':'AI javoblaringizni tinglayapti'}</h2><p>${bad?'Quyidagi xabarni o‘qing.':'Odatda 30–60 soniya. Sahifani yopmang.'}</p></div>
    <div class="steps">${ps.map((p,j)=>`<div class="${p.res?'ok':p.sending?'run':p.err?'err':'wait'}"><i>${p.res?'✓':p.err?'!':p.sending?'●':j+1}</i><span>Part ${p.set.part} · ${p.res?'baholandi':p.sending?'AI tinglamoqda va baholamoqda…':p.err?esc(ERR[p.err]||ERR.fail):'navbatda'}</span></div>`).join('')}</div>
    ${ps.map((p,j)=>p.err==='gap'||p.err==='empty'?gapCard(p,j):'').join('')}
    ${ps.some(p=>p.err&&!/^(limit|off|empty|gap|short|long)$/.test(p.err))?'<div class="btns"><button class="btn" id="retry">Qayta yuborish</button></div>':''}
    ${ps.some(p=>/^(limit|off|empty|short|long)$/.test(p.err))?'<div class="btns"><button class="btn line" id="leave">Bosh sahifa</button></div>':''}
    ${bad?'':`<div class="tipc"><b>Bilasizmi?</b> ${esc(RUN.tip||TIPS[0])}</div>`}`);
  paintOrb($('#orb'));
  const rb=$('#retry');if(rb)rb.onclick=()=>RUN.parts.forEach((p,j)=>{if(p.err&&!p.res&&p.err!=='gap'&&p.err!=='empty')send(j)});
  document.querySelectorAll('[data-redo]').forEach(b=>b.onclick=()=>redo(+b.dataset.redo));document.querySelectorAll('[data-skip]').forEach(b=>b.onclick=()=>skip(+b.dataset.skip));
  const lb=$('#leave');if(lb)lb.onclick=leave;
}
/* one result for the screen: a part's result as it is; the full mock = every criterion averaged over the parts, then the IELTS band */
function combine(run){
  const rs=run.parts.map(p=>Object.assign({},p.res,{audio:p.items.map(x=>x.url),quiet:p.items.map(x=>x.quiet||x.hid),skip:p.skip||0}));
  if(rs.length===1)return rs[0];
  /* each criterion is a whole band in IELTS: the parts' average, rounded to the nearest whole band */
  const sc={};CRIT.forEach(([k])=>{sc[k]=Math.round(rs.reduce((a,r)=>a+((r.scores||{})[k]||0),0)/rs.length)});
  /* the next steps: taken in turn from each part (first steps first), no title twice */
  const steps=[],seen={};for(let j=0;j<3;j++)rs.forEach(r=>{const x=(r.steps_uz||[])[j];if(x&&x.t&&!seen[x.t.toLowerCase()]){seen[x.t.toLowerCase()]=1;steps.push(x)}});steps.splice(3);
  return {kind:'ielts-speaking',part:'full',mock:run.mockId,scores:sc,band:ieltsRound(CRIT.reduce((a,[k])=>a+sc[k],0)/4),parts:rs,steps_uz:steps,topic:rs.map(r=>r.topic).filter(Boolean).join(' · ')};
}

/* ---------------- the result ---------------- */
/* "Yana mashq": the same mode again, unless today's limit for it is used up */
function again(m){const md=MODES[m];if(!md||!Q||!Q.on||leftOf(md.k)===0){toast('Bugungi limit tugadi — ertaga yana urinib ko‘ring.',3500);home();return}start(m)}
function showResult(r,back,prev){
  backTo(back);room(false);
  const full=r.part==='full'&&Array.isArray(r.parts),band=+r.band||0;
  let diff='';if(prev&&prev.band!=null){const d=band-prev.band;diff=d>0?`<span class="up g">▲ +${fmtBand(d)} oldingi natijadan</span>`:d<0?`<span class="up r">▼ −${fmtBand(-d)} oldingi natijadan</span>`:`<span class="up">Oldingi natija bilan bir xil</span>`}
  const head=`<div class="res band"><div class="k">${full?'To‘liq imtihon':'Part '+esc(r.part)} · natija</div>
      <div class="big" style="--p:${band/9*100}"><div><span><b>${fmtBand(band)}</b><small>OVERALL BAND</small></span></div></div>
      ${diff}${r.topic?`<p class="tp">${esc(r.topic)}</p>`:''}<span class="tag">Taxminiy baho · AI</span></div>
    <div class="crit">${CRIT.map(([k,en,uz])=>{const v=(r.scores||{})[k]||0;
      return `<div class="c"><div class="r" style="--p:${v/9*100};--c:${v>=7?'var(--ok)':'var(--red)'}"><span>${v}</span></div><div><b>${uz}</b><small>${en}</small></div></div>`}).join('')}</div>`;
  const nb=Math.min(9,Math.floor(band)+1),st=(r.steps_uz||[]).filter(x=>x&&x.t).slice(0,3);
  const next=st.length?`<div class="card next"><h2>Band ${nb} uchun ${st.length} ta qadam</h2>${st.map((x,j)=>`<div><i>${j+1}</i><div><b>${esc(x.t)}</b>${x.d?`<small>${esc(x.d)}</small>`:''}</div></div>`).join('')}</div>`:'';
  const cms=full?'':CRIT.map(([k,,uz])=>{const c=(r.criteria_uz||{})[k];return c?`<div><b>${uz}</b>${esc(c)}</div>`:''}).join('');
  const crit=cms?`<div class="card"><h2>Mezonlar bo‘yicha izoh</h2><div class="cms">${cms}</div></div>`:'';
  if(!full){view(head+next+crit+partBody(r));return}
  view(head+next+`<div class="tabs">${r.parts.map((p,j)=>`<button type="button" data-t="${j}"${j?'':' class="on"'}>Part ${esc(p.part)} · ${fmtBand(p.band||0)}</button>`).join('')}</div><div id="pb">${partBody(r.parts[0],'full')}</div>`);
  document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('on',x===b));$('#pb').innerHTML=partBody(r.parts[+b.dataset.t],'full')});
}
function partBody(r,mode){
  const li=a=>(a||[]).map(x=>`<li>${esc(x)}</li>`).join('');
  const fu=r.fu||[],PW=(r.pronunciation||[]).filter(p=>p&&p.word&&/^[A-Za-z-]+$/.test(p.word));let qn=0;
  /* the words Gemini heard said wrongly are underlined in red where they first appear in that answer (on the plain text only, never inside a tag) */
  const mark=(t,i)=>{const ws=PW.filter(p=>(p.q||0)===i+1).map(p=>p.word.toLowerCase()),done={};
    return String(t).split(/([A-Za-z-]+)/).map((x,j)=>{const k=x.toLowerCase();if(j%2&&ws.indexOf(k)>=0&&!done[k]){done[k]=1;return '<u class="pw">'+esc(x)+'</u>'}return esc(x)}).join('')};
  const qs=(r.qs||[]).map((q,i)=>{const tr=(r.transcripts||[])[i]||'',b=(r.better||[]).find(x=>x.q===i+1),au=(r.audio||[])[i],qt=(r.quiet||[])[i],f=fu[i];if(!f)qn++;
    return `<div class="qa${f?' fu':''}"><div class="q">${f?'<i>Qo‘shimcha savol</i>':qn+'. '}${esc(q)}</div>${au?`<audio controls preload="none" src="${au}"></audio>`:''}
      <div class="tr${tr?'':' empty'}">${tr?mark(tr,i):'Javob eshitilmadi yoki ingliz tilida emas.'}</div>${qt?'<div class="note warn">Bu javob juda jim yozilgan yoki yozuv paytida ekran o‘chgan.</div>':''}
      ${(r.notes_uz||[])[i]?`<div class="nt">${esc(r.notes_uz[i])}</div>`:''}
      ${b?`<details><summary>Yaxshiroq javob namunasi</summary><div class="bt">${esc(b.answer)}</div></details>`:''}</div>`}).join('');
  const ms=(r.mistakes||[]).map(m=>`<div><s>${esc(m.original)}</s> → <ins>${esc(m.correction)}</ins><em>${esc(m.type)}</em><small>${esc(m.explain_uz)}</small></div>`).join('');
  /* each word: how it sounded → how to say it (respelling + IPA), a tip, and a button that says it with the free voice */
  const pr=(r.pronunciation||[]).filter(p=>p&&p.word).map(p=>`<div><div class="pt"><b>${esc(p.word)}</b>${p.heard&&p.heard.toLowerCase()!==p.word.toLowerCase()?`<span>eshitildi: «${esc(p.heard)}»</span>`:''}</div>
    ${p.say||p.ipa?`<div class="ps">${p.say?`<span class="say">${esc(p.say)}</span>`:''}${p.ipa?`<span class="ipa">${esc(p.ipa)}</span>`:''}<button type="button" class="lis" data-w="${esc(p.word)}">🔊 Tinglash</button></div>`:''}
    ${p.tip_uz?`<small>${esc(p.tip_uz)}</small>`:''}</div>`).join('');
  /* real pronunciation scores (Azure, when the teacher saved its key): bars out of 100 and every word coloured by its score */
  const az=r.az&&r.az.pron!=null?r.az:null;
  const bar=(l,v)=>v==null?'':`<div class="bar"><span>${l}</span><i><b style="width:${+v}%;background:${v>=80?'var(--ok)':v>=60?'var(--warn)':'var(--bad)'}"></b></i><span>${+v}</span></div>`;
  const ws=az?(az.answers||[]).map((a,i)=>a&&(a.words||[]).length?`<div class="ws"><small>${i+1}-javob · ${+a.pron}/100</small>${a.words.map(w=>{const v=+w[1];return `<span${v<60||w[2]==='Mispronunciation'?' class="w3"':v<80?' class="w2"':''}>${esc(w[0])}</span>`}).join(' ')}</div>`:'').join(''):'';
  const pa=az?`<div class="card pa"><h2>Talaffuz tahlili</h2><div class="bars">${bar('Talaffuz',az.pron)}${bar('Aniqlik',az.acc)}${bar('Ravonlik',az.flu)}${bar('Ohang',az.pros)}</div>
    <p class="lg"><span class="w2">och sariq</span> — biroz noaniq, <span class="w3">to‘q sariq</span> — noto‘g‘ri aytilgan so‘z</p>${ws}${pr?`<div class="pws" style="margin-top:12px">${pr}</div>`:''}</div>`:'';
  const snd=r.sounds_uz?`<p class="snd">${esc(r.sounds_uz)}</p>`:'';
  return `${r.skip?`<div class="note warn">${r.skip} ta savol baholanmadi: javobning ovozi yozilmagan.</div>`:''}${r.summary_uz?`<div class="card"><h2>Ekzaminator xulosasi</h2><p style="margin:0">${esc(r.summary_uz)}</p></div>`:''}
    ${(r.strengths_uz||[]).length?`<div class="card"><h2>Yaxshi tomonlar</h2><ul class="li">${li(r.strengths_uz)}</ul></div>`:''}
    <div class="card"><h2>Savollar va javoblaringiz</h2>${qs}</div>
    ${ms?`<div class="card"><h2>Xatolar</h2><div class="mis">${ms}</div></div>`:''}
    ${pa||(pr||snd?`<div class="card pa"><h2>Talaffuz tahlili</h2>${snd}${pr?`<p class="lg">Javoblaringizda <u class="pw" style="text-decoration:underline wavy var(--wrong);color:var(--bad);font-weight:600">sariq</u> chizilgan so‘zlar:</p><div class="pws">${pr}</div>`:''}</div>`:'')}
    ${r.plan_uz?`<div class="card"><h2>Shu hafta nima qilish kerak</h2><p style="margin:0">${esc(r.plan_uz)}</p></div>`:''}
    <div class="btns" style="margin-top:16px"><button class="btn ink" onclick="home()">Bosh sahifa</button><button class="btn" onclick="again('${mode||esc(r.part)}')">Yana mashq</button></div>`;
}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.lis');if(b&&!RUN){spStop();spSay(b.dataset.w)}});
boot();
